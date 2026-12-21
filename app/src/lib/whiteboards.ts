import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Whiteboards (/whiteboard, 2026-12-18): drawing boards made with Excalidraw.
 * Same isolation rule as everywhere: userId in every WHERE, single-row writes via
 * updateMany/deleteMany on `{ id, userId }`, and a linked ticket must be the user's own.
 */

/** The largest scene we keep. Vercel refuses request bodies over 4.5 MB, so the save stops before that. */
export const MAX_WHITEBOARD_BYTES = 4 * 1024 * 1024;

const TICKET_SELECT = { id: true, ticketId: true, title: true } as const;

/** The list never loads `scene` (it can hold images). */
const LIST_SELECT = {
  id: true,
  title: true,
  template: true,
  preview: true,
  updatedAt: true,
  ticket: { select: TICKET_SELECT },
} as const;

export async function listWhiteboards(userId: string) {
  return prisma.whiteboard.findMany({ where: { userId }, select: LIST_SELECT, orderBy: { updatedAt: "desc" } });
}

export async function getWhiteboard(userId: string, whiteboardId: string) {
  return prisma.whiteboard.findFirst({
    where: { id: whiteboardId, userId },
    select: { ...LIST_SELECT, scene: true },
  });
}

/** Tickets to link a board to: the newest first. */
export async function listTicketChoices(userId: string) {
  return prisma.ticket.findMany({ where: { userId }, select: TICKET_SELECT, orderBy: { updatedAt: "desc" }, take: 300 });
}

/** undefined = no ticket asked for; null = the ticket isn't this user's. */
async function ownTicketId(userId: string, ticketId: string | null): Promise<string | null | undefined> {
  if (!ticketId) return undefined;
  const ticket = await prisma.ticket.findFirst({ where: { id: ticketId, userId }, select: { id: true } });
  return ticket ? ticket.id : null;
}

export async function createWhiteboard(userId: string, data: { title: string; template: string; ticketId: string | null }) {
  const ticketId = await ownTicketId(userId, data.ticketId);
  if (ticketId === null) return null;
  return prisma.whiteboard.create({
    data: { userId, title: data.title, template: data.template, ticketId: ticketId ?? null },
    select: { id: true },
  });
}

export async function updateWhiteboard(userId: string, whiteboardId: string, data: { title: string; ticketId: string | null }) {
  const ticketId = await ownTicketId(userId, data.ticketId);
  if (ticketId === null) return false;
  const { count } = await prisma.whiteboard.updateMany({
    where: { id: whiteboardId, userId },
    data: { title: data.title, ticketId: ticketId ?? null },
  });
  return count > 0;
}

export async function saveWhiteboardScene(userId: string, whiteboardId: string, scene: unknown, preview: string | null) {
  const { count } = await prisma.whiteboard.updateMany({
    where: { id: whiteboardId, userId },
    data: { scene: scene as Prisma.InputJsonValue, preview },
  });
  return count > 0;
}

/** A copy with the same drawing, named "… (copy)". */
export async function duplicateWhiteboard(userId: string, whiteboardId: string) {
  const source = await prisma.whiteboard.findFirst({
    where: { id: whiteboardId, userId },
    select: { title: true, template: true, scene: true, preview: true, ticketId: true },
  });
  if (!source) return null;
  return prisma.whiteboard.create({
    data: {
      userId,
      title: `${source.title} (copy)`.slice(0, 120),
      template: source.template,
      scene: source.scene === null ? Prisma.DbNull : (source.scene as Prisma.InputJsonValue),
      preview: source.preview,
      ticketId: source.ticketId,
    },
    select: { id: true },
  });
}

export async function deleteWhiteboard(userId: string, whiteboardId: string) {
  const { count } = await prisma.whiteboard.deleteMany({ where: { id: whiteboardId, userId } });
  return count > 0;
}
