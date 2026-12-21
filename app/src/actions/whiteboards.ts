"use server";

import { revalidatePath } from "next/cache";

import { fail, notFound, ok, parseOrFail } from "@/lib/result";
import { requireUserId } from "@/lib/session";
import { createWhiteboardSchema, updateWhiteboardSchema, whiteboardIdSchema } from "@/lib/validation";
import * as whiteboards from "@/lib/whiteboards";

/** /whiteboard. The drawing itself saves through PUT /api/whiteboards/[id] (it can pass 1 MB). */

export async function createWhiteboard(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(createWhiteboardSchema, input);
  if (!parsed.ok) return parsed;

  const board = await whiteboards.createWhiteboard(userId, parsed.data);
  if (!board) return fail("VALIDATION_ERROR", "That ticket isn't in your workspace", { ticketId: "Pick one of your tickets" });

  revalidatePath("/whiteboard");
  return ok(board);
}

export async function updateWhiteboard(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(updateWhiteboardSchema, input);
  if (!parsed.ok) return parsed;

  const { whiteboardId, ...data } = parsed.data;
  const saved = await whiteboards.updateWhiteboard(userId, whiteboardId, data);
  if (!saved) return notFound("Board not found");

  revalidatePath("/whiteboard");
  revalidatePath(`/whiteboard/${whiteboardId}`);
  return ok({ saved: true });
}

export async function duplicateWhiteboard(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(whiteboardIdSchema, input);
  if (!parsed.ok) return parsed;

  const board = await whiteboards.duplicateWhiteboard(userId, parsed.data.whiteboardId);
  if (!board) return notFound("Board not found");

  revalidatePath("/whiteboard");
  return ok(board);
}

export async function deleteWhiteboard(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(whiteboardIdSchema, input);
  if (!parsed.ok) return parsed;

  const removed = await whiteboards.deleteWhiteboard(userId, parsed.data.whiteboardId);
  if (!removed) return notFound("Board not found");

  revalidatePath("/whiteboard");
  return ok({ removed: true });
}
