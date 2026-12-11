"use server";

import { revalidatePath } from "next/cache";

import * as contributions from "@/lib/contributions";
import * as drupal from "@/lib/drupal-check";
import * as mac from "@/lib/mac-check";
import { fail, notFound, ok, parseOrFail } from "@/lib/result";
import { requireUserId } from "@/lib/session";
import { contributionIdSchema, createContributionSchema, drupalAccountSchema, drupalCheckSchema, updateContributionSchema } from "@/lib/validation";

/** /contributions. The Mac's own reports come through /api/contributions/check. */

const TAKEN = "This issue is already in your table";

export async function createContribution(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(createContributionSchema, input);
  if (!parsed.ok) return parsed;

  const created = await contributions.createContribution(userId, parsed.data);
  if (!created) return fail("CONFLICT", TAKEN, { issue: TAKEN });
  revalidatePath("/contributions");
  return ok(created);
}

/** One contribution with its long texts, for the Edit popup opened from the table. */
export async function getContribution(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(contributionIdSchema, input);
  if (!parsed.ok) return parsed;

  const contribution = await contributions.getContribution(userId, parsed.data.contributionId);
  return contribution ? ok(contribution) : notFound("Contribution not found");
}

export async function updateContribution(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(updateContributionSchema, input);
  if (!parsed.ok) return parsed;

  const result = await contributions.updateContribution(userId, parsed.data);
  if (result === "taken") return fail("CONFLICT", TAKEN, { issue: TAKEN });
  if (result === "missing") return notFound("Contribution not found");
  revalidatePath("/contributions", "layout");
  return ok({ saved: true });
}

export async function removeContribution(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(contributionIdSchema, input);
  if (!parsed.ok) return parsed;

  if (!(await contributions.removeContribution(userId, parsed.data.contributionId))) return notFound("Contribution not found");
  revalidatePath("/contributions");
  return ok({ removed: true });
}

/** Makes the token the Mac check reports with, ending any earlier one. Returned once, never again. */
export async function createMacToken() {
  const userId = await requireUserId();
  const token = await mac.createMacToken(userId);
  revalidatePath("/contributions");
  return ok({ token });
}

/** Ends the Mac's access. The table stays as it is. */
export async function disconnectMac() {
  const userId = await requireUserId();
  await mac.removeMacConnection(userId);
  revalidatePath("/contributions");
  return ok({ disconnected: true });
}

const UNREACHABLE = "Couldn't reach drupal.org. Try again in a few minutes.";

/** Reads drupal.org now. `known` is false when it isn't clear yet whose account to read; `changed` counts the fixes that look different now. `restore`: the user pressed Refresh. */
export async function checkDrupal(input?: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(drupalCheckSchema, input ?? {});
  if (!parsed.ok) return parsed;
  try {
    const before = new Map((await contributions.listContributions(userId)).map((row) => [row.id, JSON.stringify(row)]));
    const known = await drupal.checkDrupal(userId, parsed.data);
    const changed = (await contributions.listContributions(userId)).filter((row) => before.get(row.id) !== JSON.stringify(row)).length;
    revalidatePath("/contributions", "layout");
    return ok({ known, changed });
  } catch (error) {
    console.error("drupal.org check failed", error);
    return fail("INTERNAL_ERROR", UNREACHABLE);
  }
}

export async function saveDrupalAccount(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(drupalAccountSchema, input);
  if (!parsed.ok) return parsed;

  try {
    if (!(await drupal.saveDrupalAccount(userId, parsed.data.username))) return fail("NOT_FOUND", "drupal.org has no user with that name", { username: "drupal.org has no user with that name" });
  } catch (error) {
    console.error("drupal.org user lookup failed", error);
    return fail("INTERNAL_ERROR", UNREACHABLE);
  }
  return checkDrupal();
}
