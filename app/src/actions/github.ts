"use server";

import { revalidatePath } from "next/cache";

import * as github from "@/lib/github";
import { GITHUB_PROBLEMS } from "@/lib/github-problems";
import { fail, notFound, ok, parseOrFail } from "@/lib/result";
import { requireUserId } from "@/lib/session";
import { connectGithubSchema, disconnectGithubSchema, readAboutSchema } from "@/lib/validation";

async function connectionsAfter(userId: string) {
  revalidatePath("/repositories");
  revalidatePath("/profile");
  return ok((await github.getGithub(userId)).connections);
}

/** Profile → GitHub. Input: { token, owner }. The token is never sent back. */
export async function connectGithub(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(connectGithubSchema, input);
  if (!parsed.ok) return parsed;
  const result = await github.connectGithub(userId, parsed.data.token, parsed.data.owner);
  if (!result.ok) {
    const { problem } = result;
    const message = problem === "expired" ? "GitHub doesn’t accept this token. Copy it again, or make a new one." : GITHUB_PROBLEMS[problem];
    return fail("VALIDATION_ERROR", message, { [problem === "owner" ? "owner" : "token"]: message });
  }
  return connectionsAfter(userId);
}

/** What a repository is about, from its README. Input: { owner, repoId } */
export async function readRepoAbout(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(readAboutSchema, input);
  if (!parsed.ok) return parsed;
  const about = await github.readAbout(userId, parsed.data.owner, parsed.data.repoId);
  return about ? ok(about) : notFound("Couldn't read the README just now");
}

/** Input: { id } */
export async function disconnectGithub(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(disconnectGithubSchema, input);
  if (!parsed.ok) return parsed;
  if (!(await github.disconnectGithub(userId, parsed.data.id))) return notFound("That connection is already gone");
  return connectionsAfter(userId);
}

/** Repositories → Refresh, and by itself when the saved list is old. */
export async function checkGithub() {
  const userId = await requireUserId();
  await github.checkGithub(userId);
  return connectionsAfter(userId);
}
