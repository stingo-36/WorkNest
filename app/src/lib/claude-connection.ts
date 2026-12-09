import "server-only";

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { artifactDestinationSchema, type ArtifactDestination } from "@/lib/validation";

/**
 * Profile → Claude: who is calling `/api/mcp`. One token per account, made by the
 * user and pasted into Claude Code. It reaches the tools in `lib/claude-tools.ts`
 * and nothing else. Making a new one, disconnecting, or changing the password
 * ends it.
 */

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

export type ClaudeConnectionView = { createdAt: string; lastUsedAt: string | null };

export async function getClaudeConnection(userId: string): Promise<ClaudeConnectionView | null> {
  const row = await prisma.claudeConnection.findUnique({
    where: { userId },
    select: { createdAt: true, lastUsedAt: true, authVersion: true, user: { select: { authVersion: true } } },
  });
  if (!row || row.authVersion !== row.user.authVersion) return null;
  return { createdAt: row.createdAt.toISOString(), lastUsedAt: row.lastUsedAt?.toISOString() ?? null };
}

/** Makes the account's token, replacing any earlier one. The caller shows it once; it can't be read back. */
export async function createClaudeToken(userId: string) {
  const token = `wnc_${randomBytes(32).toString("base64url")}`;
  const { authVersion } = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { authVersion: true } });
  const data = { tokenHash: hashOf(token), authVersion, createdAt: new Date(), lastUsedAt: null };
  await prisma.claudeConnection.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  return token;
}

export async function removeClaudeConnection(userId: string) {
  await prisma.claudeConnection.deleteMany({ where: { userId } });
}

const bearer = (request: Request) => /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;

export type ClaudeCaller = { userId: string; tokenHash: string };

/** The connection with this hash, if it still stands. */
async function findCaller(tokenHash: string): Promise<ClaudeCaller | null> {
  const row = await prisma.claudeConnection.findUnique({
    where: { tokenHash },
    select: { userId: true, authVersion: true, user: { select: { authVersion: true } } },
  });
  return row && row.authVersion === row.user.authVersion ? { userId: row.userId, tokenHash } : null;
}

/** Who a request from Claude belongs to, or null when its token is wrong or ended. */
export async function verifyClaudeToken(request: Request): Promise<ClaudeCaller | null> {
  const token = bearer(request);
  if (!token?.startsWith("wnc_")) return null;
  const caller = await findCaller(hashOf(token));
  if (caller) await prisma.claudeConnection.updateMany({ where: { userId: caller.userId }, data: { lastUsedAt: new Date() } });
  return caller;
}

/*
 * Upload passes. Claude Code can send a file from disk byte for byte, but the
 * Claude that writes the command never sees the token (it lives in Claude Code's
 * settings). So a tool hands it a pass that is good for one destination and a few
 * minutes: the details, signed with AUTH_SECRET, in the URL-safe form
 * `<base64url json>.<signature>`.
 */

export const UPLOAD_PASS_MINUTES = 15;

const passSchema = z.object({ hash: z.string(), expires: z.number(), to: artifactDestinationSchema });

function sign(body: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required to sign upload passes");
  return createHmac("sha256", secret).update(`claude-upload:${body}`).digest("base64url");
}

export function createUploadPass(caller: ClaudeCaller, to: ArtifactDestination) {
  const body = Buffer.from(JSON.stringify({ hash: caller.tokenHash, expires: Date.now() + UPLOAD_PASS_MINUTES * 60_000, to })).toString("base64url");
  return `${body}.${sign(body)}`;
}

/** Who a pass belongs to and where its file goes. Ending the connection ends its passes too. */
export async function verifyUploadPass(request: Request): Promise<{ caller: ClaudeCaller; to: ArtifactDestination } | null> {
  const [body, signature, extra] = (bearer(request) ?? "").split(".");
  if (!body || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  const pass = passSchema.safeParse(JSON.parse(Buffer.from(body, "base64url").toString()));
  if (!pass.success || pass.data.expires < Date.now()) return null;
  const caller = await findCaller(pass.data.hash);
  return caller && { caller, to: pass.data.to };
}
