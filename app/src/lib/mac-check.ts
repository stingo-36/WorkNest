import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { prisma } from "@/lib/prisma";

/**
 * Contributions → Connect your Mac: who is calling `/api/contributions/check`.
 * One token per account, kept as a hash, good for that one address. Making a new
 * one, disconnecting, or changing the password ends it (as lib/claude-connection.ts).
 */

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

export type MacConnectionView = { createdAt: string; lastCheckedAt: string | null };

export async function getMacConnection(userId: string): Promise<MacConnectionView | null> {
  const row = await prisma.macConnection.findUnique({
    where: { userId },
    select: { createdAt: true, lastCheckedAt: true, authVersion: true, user: { select: { authVersion: true } } },
  });
  if (!row || row.authVersion !== row.user.authVersion) return null;
  return { createdAt: row.createdAt.toISOString(), lastCheckedAt: row.lastCheckedAt?.toISOString() ?? null };
}

/** Makes the account's token, replacing any earlier one. The caller shows it once; it can't be read back. */
export async function createMacToken(userId: string) {
  const token = `wnm_${randomBytes(32).toString("base64url")}`;
  const { authVersion } = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { authVersion: true } });
  const data = { tokenHash: hashOf(token), authVersion, createdAt: new Date(), lastCheckedAt: null };
  await prisma.macConnection.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  return token;
}

export async function removeMacConnection(userId: string) {
  await prisma.macConnection.deleteMany({ where: { userId } });
}

/** Whose Mac is reporting, or null when its token is wrong or ended. */
export async function verifyMacToken(request: Request): Promise<string | null> {
  const token = /^Bearer\s+(wnm_\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return null;
  const row = await prisma.macConnection.findUnique({
    where: { tokenHash: hashOf(token) },
    select: { userId: true, authVersion: true, user: { select: { authVersion: true } } },
  });
  return row && row.authVersion === row.user.authVersion ? row.userId : null;
}

export async function markMacChecked(userId: string) {
  await prisma.macConnection.updateMany({ where: { userId }, data: { lastCheckedAt: new Date() } });
}
