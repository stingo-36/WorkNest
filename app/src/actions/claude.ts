"use server";

import { revalidatePath } from "next/cache";

import * as claude from "@/lib/claude-connection";
import { ok } from "@/lib/result";
import { requireUserId } from "@/lib/session";

/** Makes the token Claude Code connects with, ending any earlier one. Returned once, never again. */
export async function createClaudeToken() {
  const userId = await requireUserId();
  const token = await claude.createClaudeToken(userId);
  revalidatePath("/profile");
  return ok({ token, connection: await claude.getClaudeConnection(userId) });
}

/** Ends Claude's access. What it saved stays. */
export async function disconnectClaude() {
  const userId = await requireUserId();
  await claude.removeClaudeConnection(userId);
  revalidatePath("/profile");
  return ok({ disconnected: true });
}
