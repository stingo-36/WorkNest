import "server-only";

import { prisma } from "@/lib/prisma";
import { parseDrupalDigest } from "@/lib/drupal-digest";
import { open, seal } from "@/lib/secret-box";

/**
 * Profile → Gmail import. One read-only Gmail account per user. New emails
 * whose subject starts with the chosen text are checked for modules and their original dates.
 *
 * Plain fetch against Google's OAuth and Gmail REST endpoints — no SDK. Needs
 * GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET (a Google Cloud OAuth "Web" client
 * with the Gmail API enabled); without them the Profile card says it's off.
 */

const SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";
/** Pages load at most this often trigger a background check. */
const STALE_MS = 6 * 60 * 60 * 1000;
const MESSAGE_PAGE_SIZE = 500;
/**
 * Bump when the parser learns a new digest layout: receipts below it that added
 * nothing are parsed again; successful ones only get their dates refreshed.
 * 2 — Module Watch table layout (2026-12-17).
 */
const CHECKED_VERSION = 2;
/** The stored rule column is still called `label`; it holds the subject prefix. */
const DEFAULT_SUBJECT = "Drupal Daily News";

export function gmailConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function gmailAuthUrl(state: string, redirectUri: string) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPE,
    // offline + consent: Google only returns a refresh token on a fresh consent.
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

async function tokenRequest(body: Record<string, string>) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      ...body,
    }),
  });
  const data = (await response.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string; error_description?: string };
  if (!response.ok || !data.access_token) throw new Error(data.error_description ?? data.error ?? `Google token request failed (${response.status})`);
  return data;
}

async function gmailGet<T>(accessToken: string, path: string): Promise<T> {
  const response = await fetch(`${GMAIL}${path}`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!response.ok) throw new Error(`Gmail request failed (${response.status})`);
  return response.json() as Promise<T>;
}

/** OAuth callback: swap the code for tokens and store the connection. */
export async function connectGmail(userId: string, code: string, redirectUri: string) {
  const tokens = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri });
  if (!tokens.refresh_token) throw new Error("Google didn't return a refresh token. Remove WorkNest from your Google account's third-party access and connect again.");
  const profile = await gmailGet<{ emailAddress: string }>(tokens.access_token!, "/profile");
  await prisma.gmailConnection.upsert({
    where: { userId },
    create: { userId, label: DEFAULT_SUBJECT, email: profile.emailAddress, refreshToken: seal(tokens.refresh_token) },
    update: { email: profile.emailAddress, refreshToken: seal(tokens.refresh_token), lastSyncError: null },
  });
}

export type GmailStatus = {
  configured: boolean;
  email: string | null;
  label: string;
  resourceType: string;
  lastSyncAt: string | null;
  lastSyncError: string | null;
};

export async function getGmailStatus(userId: string): Promise<GmailStatus> {
  const connection = await prisma.gmailConnection.findUnique({ where: { userId } });
  return {
    configured: gmailConfigured(),
    email: connection?.email ?? null,
    label: connection?.label ?? DEFAULT_SUBJECT,
    resourceType: connection?.resourceType ?? "Drupal",
    lastSyncAt: connection?.lastSyncAt?.toISOString() ?? null,
    lastSyncError: connection?.lastSyncError ?? null,
  };
}

export async function saveGmailRule(userId: string, rule: { label: string; resourceType: string }) {
  const result = await prisma.gmailConnection.updateMany({ where: { userId }, data: rule });
  return result.count > 0;
}

export async function disconnectGmail(userId: string) {
  const connection = await prisma.gmailConnection.findUnique({ where: { userId } });
  if (!connection) return;
  const token = open(connection.refreshToken);
  // Best effort: also revoke on Google's side so the grant doesn't linger.
  if (token) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: "POST" }).catch(() => undefined);
  await prisma.gmailConnection.delete({ where: { userId } });
}

type GmailPart = { mimeType?: string; body?: { data?: string }; parts?: GmailPart[] };
type GmailMessage = { internalDate?: string; payload?: GmailPart & { headers?: Array<{ name: string; value: string }> } };
type GmailMessagePage = { messages?: Array<{ id: string }>; nextPageToken?: string };
type GmailImportRule = { refreshToken: string; label: string; resourceType: string };

/** The HTML body (or the plain text if there's no HTML) of a message. */
function messageBody(part: GmailPart | undefined): string {
  const find = (node: GmailPart | undefined, type: string): string | null => {
    if (!node) return null;
    if (node.mimeType === type && node.body?.data) return Buffer.from(node.body.data, "base64url").toString("utf8");
    for (const child of node.parts ?? []) {
      const hit = find(child, type);
      if (hit) return hit;
    }
    return null;
  };
  return find(part, "text/html") ?? find(part, "text/plain")?.replace(/\n/g, "<br>") ?? "";
}

function messageHeader(message: GmailMessage, name: string) {
  return message.payload?.headers?.find((header) => header.name.toLowerCase() === name)?.value ?? "";
}

function messageDate(message: GmailMessage) {
  const timestamp = message.internalDate ? Number(message.internalDate) : NaN;
  const received = new Date(timestamp);
  if (Number.isFinite(received.getTime())) return received;
  const sent = new Date(messageHeader(message, "date"));
  return Number.isFinite(sent.getTime()) ? sent : null;
}

/** Gmail's search only finds the words anywhere in the subject; `startsWithSubject` does the rest. */
async function listSubjectMessages(accessToken: string, prefix: string) {
  const ids = new Set<string>();
  const params = new URLSearchParams({ q: `subject:"${prefix.replaceAll('"', " ")}"`, maxResults: String(MESSAGE_PAGE_SIZE) });
  let page: GmailMessagePage;
  do {
    page = await gmailGet<GmailMessagePage>(accessToken, `/messages?${params}`);
    for (const message of page.messages ?? []) ids.add(message.id);
    if (page.nextPageToken) params.set("pageToken", page.nextPageToken);
  } while (page.nextPageToken);
  return [...ids];
}

const startsWithSubject = (message: GmailMessage, prefix: string) => messageHeader(message, "subject").trim().toLowerCase().startsWith(prefix.toLowerCase());

async function saveGmailMessage(userId: string, rule: GmailImportRule, id: string, message: GmailMessage) {
  const sourceEmailDate = messageDate(message);
  return prisma.$transaction(async (tx) => {
    // Serialize writes to the same account. An overlapping sync must recheck
    // the receipt and existing URLs after the earlier transaction commits.
    const connection = await tx.$queryRaw<Array<{ userId: string }>>`
      SELECT "userId" FROM "GmailConnection"
      WHERE "userId" = ${userId} AND "refreshToken" = ${rule.refreshToken}
        AND "label" = ${rule.label} AND "resourceType" = ${rule.resourceType}
      FOR UPDATE
    `;
    if (!connection.length) throw new Error("Gmail import settings changed. Check again.");

    const key = { userId, messageId: id };
    const receipt = await tx.gmailImport.findUnique({ where: { userId_messageId: key } });
    if (receipt?.undone || (receipt?.checkedVersion ?? 0) >= CHECKED_VERSION) return null;

    // Previously imported emails are revisited for dates only. This also
    // preserves resources that were edited or deleted after the first import.
    if (receipt && receipt.added > 0) {
      if (sourceEmailDate) {
        await tx.resource.updateMany({
          where: { userId, source: "gmail", sourceMessageId: id, sourceEmailDate: null },
          data: { sourceEmailDate },
        });
      }
      await tx.gmailImport.update({ where: { userId_messageId: key }, data: { checkedVersion: CHECKED_VERSION } });
      return 0;
    }

    const subject = messageHeader(message, "subject");
    const modules = parseDrupalDigest(messageBody(message.payload), subject);
    const existing = new Set((await tx.resource.findMany({
      where: { userId, url: { in: modules.map((module) => module.url) } },
      select: { url: true },
    })).map((row) => row.url));
    const fresh = modules.filter((module) => !existing.has(module.url));
    if (fresh.length) {
      await tx.resource.createMany({
        data: fresh.map((module) => ({
          userId,
          type: rule.resourceType,
          title: module.title.slice(0, 200),
          url: module.url,
          description: module.description,
          tags: ["drupal"],
          favorite: module.moduleOfTheDay,
          source: "gmail",
          sourceMessageId: id,
          sourceEmailDate,
        })),
      });
    }
    const result = { subject: subject.slice(0, 300), added: fresh.length, checkedVersion: CHECKED_VERSION };
    await tx.gmailImport.upsert({
      where: { userId_messageId: key },
      create: { ...key, ...result },
      update: { ...result, ...(fresh.length ? { importedAt: new Date() } : {}) },
    });
    return fresh.length;
  });
}

export type SyncResult = { checked: number; added: number; matched: number };

/**
 * Scan every matching subject for unchecked emails and backfill legacy dates.
 * With `onlyIfStale`, does nothing when the last check was under six hours ago.
 */
export async function syncGmail(userId: string, { onlyIfStale = false } = {}): Promise<SyncResult | null> {
  if (!gmailConfigured()) return null;
  const connection = await prisma.gmailConnection.findUnique({ where: { userId } });
  if (!connection) return null;
  if (onlyIfStale && connection.lastSyncAt && Date.now() - connection.lastSyncAt.getTime() < STALE_MS) return null;
  const { refreshToken: savedToken, label, resourceType } = connection;
  const rule = { refreshToken: savedToken, label, resourceType };

  try {
    const refreshToken = open(connection.refreshToken);
    if (!refreshToken) throw new Error("The saved Gmail connection can't be read any more. Connect Gmail again.");
    const { access_token: accessToken } = await tokenRequest({ refresh_token: refreshToken, grant_type: "refresh_token" });

    const ids = await listSubjectMessages(accessToken!, label);
    let checked = 0;
    let added = 0;
    // Preserve oldest-first import order without putting every match's
    // message IDs into a single database query.
    ids.reverse();
    for (let offset = 0; offset < ids.length; offset += MESSAGE_PAGE_SIZE) {
      const batch = ids.slice(offset, offset + MESSAGE_PAGE_SIZE);
      const receipts = new Map((await prisma.gmailImport.findMany({
        where: { userId, messageId: { in: batch } },
        select: { messageId: true, checkedVersion: true, added: true, undone: true },
      })).map((receipt) => [receipt.messageId, receipt]));
      for (const id of batch) {
        const receipt = receipts.get(id);
        if (receipt?.undone || (receipt?.checkedVersion ?? 0) >= CHECKED_VERSION) continue;
        const query = receipt && receipt.added > 0 ? "format=metadata&metadataHeaders=Date&metadataHeaders=Subject" : "format=full";
        const message = await gmailGet<GmailMessage>(accessToken!, `/messages/${encodeURIComponent(id)}?${query}`);
        if (!startsWithSubject(message, label)) continue;
        const count = await saveGmailMessage(userId, rule, id, message);
        if (count !== null) {
          checked++;
          added += count;
        }
      }
    }

    const { count } = await prisma.gmailConnection.updateMany({ where: { userId, ...rule }, data: { lastSyncAt: new Date(), lastSyncError: null } });
    if (!count) throw new Error("Gmail import settings changed. Check again.");
    return { checked, added, matched: ids.length };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gmail import failed";
    await prisma.gmailConnection.updateMany({ where: { userId, ...rule }, data: { lastSyncAt: new Date(), lastSyncError: message.slice(0, 300) } });
    throw error;
  }
}

/** The most recent import that added something and wasn't undone — for the "N added · Undo" line. */
export async function latestGmailImport(userId: string) {
  const row = await prisma.gmailImport.findFirst({ where: { userId, undone: false, added: { gt: 0 } }, orderBy: { importedAt: "desc" } });
  return row ? { messageId: row.messageId, added: row.added, importedAt: row.importedAt.toISOString() } : null;
}

/** Remove what one email added. The email stays marked as read, so it isn't imported again. */
export async function undoGmailImport(userId: string, messageId: string) {
  const [removed] = await prisma.$transaction([
    prisma.resource.deleteMany({ where: { userId, source: "gmail", sourceMessageId: messageId } }),
    prisma.gmailImport.updateMany({ where: { userId, messageId }, data: { undone: true } }),
  ]);
  return removed.count;
}
