import "server-only";

import type { z } from "zod";

import { DEFAULT_TITLE } from "@/components/work-log/day-type";
import { prisma } from "@/lib/prisma";
import {
  joinOther,
  parseDay,
  serializeDay,
  ticketStatusFor,
  type KnownTicket,
  type LineContext,
  type WriteDay,
} from "@/lib/day-lines";
import { addTicketWorkUpdate, detachTicketFromWorkLog, upsertTicketForWorkLog } from "@/lib/tickets";
import { getOrderedList } from "@/lib/user-lists";
import { getUserSettings } from "@/lib/user-settings";
import type { saveDaySchema } from "@/lib/validation";
import { normalizeTicketStatus } from "@/lib/workflow-status";
import {
  addLinkAttachment,
  addMeeting,
  deleteAttachmentRow,
  deleteMeeting,
  formatDateKey,
  getOrCreateWorkLog,
  getWorkLogByDate,
  saveLearningNotesRow,
  todayUtc,
  touchWorkLog,
  updateMeeting,
  updateWorkLogDetails,
} from "@/lib/worklogs";

/**
 * The Work Logs page's "write it in one go" day (2026-12-10): a log shown as
 * text and saved from text. `lib/day-lines.ts` reads the lines; this file turns
 * the difference into the same writes the full editor makes.
 *
 * The rule that keeps data safe: only what changed is written. Items whose text
 * is the same as before are never touched, and things a line can't show (files,
 * linked minutes, empty meeting cards) are left alone.
 */

type Log = NonNullable<Awaited<ReturnType<typeof getWorkLogByDate>>>;

const AUTO_TITLES = new Set<string>(Object.values(DEFAULT_TITLE));

/** What the line reader needs to know about this user: their tickets (newest first) and meetings. */
export async function getLineContext(userId: string): Promise<LineContext> {
  const [tickets, meetings, { ticketsEnabled }] = await Promise.all([
    prisma.ticket.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      select: { ticketId: true, title: true, status: true },
    }),
    getOrderedList(userId, "DefaultMeeting"),
    getUserSettings(userId),
  ]);
  return {
    tickets: tickets.map((ticket): KnownTicket => ({ key: ticket.ticketId, title: ticket.title, status: normalizeTicketStatus(ticket.status) })),
    meetings,
    ticketsEnabled,
  };
}

/** The day's own meeting names join the defaults, so a one-off meeting reads back as itself. */
const contextFor = (ctx: LineContext, names: string[]): LineContext => ({ ...ctx, meetings: [...new Set([...names, ...ctx.meetings])] });

export function toWriteDay(date: string, log: Log | null, ctx: LineContext): WriteDay {
  const names = log?.meetings.map((meeting) => meeting.name) ?? [];
  const lines = contextFor(ctx, names);
  const text = log
    ? serializeDay(
        {
          dayType: log.dayType,
          meetings: log.meetings,
          tickets: log.ticketUpdates.map((update) => ({ key: update.ticket.ticketId, description: update.description })),
          learningNotes: log.learningNotes,
          links: log.attachments.flatMap((item) => (item.kind === "Link" && item.url ? [item.url] : [])),
        },
        lines,
      )
    : "";
  const read = new Map(parseDay(text, lines).tickets.map((ticket) => [ticket.key, ticket.text]));
  return {
    date,
    workLogId: log?.id ?? null,
    title: log && !AUTO_TITLES.has(log.title) ? log.title : null,
    text,
    meetings: names,
    tickets: Object.fromEntries(
      (log?.ticketUpdates ?? []).map((update) => [update.ticket.ticketId, { text: read.get(update.ticket.ticketId) ?? "", status: update.status }]),
    ),
    files: log?.attachments.filter((item) => item.kind === "File").map(({ id, name }) => ({ id, name })) ?? [],
    // Summaries without a model are old code-built ones, hidden everywhere.
    summary: log?.summaryModel ? log.summary : null,
    summaryGeneratedAt: log?.summaryModel ? (log.summaryGeneratedAt?.toISOString() ?? null) : null,
    summaryStale: Boolean(log?.summaryGeneratedAt && log.updatedAt > log.summaryGeneratedAt),
    updatedAt: log?.updatedAt.toISOString() ?? null,
  };
}

export type SaveDayResult =
  | { ok: true; saved: true; created: boolean; day: WriteDay }
  /** The log changed elsewhere since the page read it: nothing written, here is the latest. */
  | { ok: true; saved: false; day: WriteDay }
  | { ok: false; message: string };

/**
 * Save a day from its text. `input.base` is the text the page started from; if
 * the stored day no longer reads the same (the full editor, Quick log, another
 * tab), nothing is written, because removing a line means removing the entry.
 */
export async function saveDay(userId: string, input: z.output<typeof saveDaySchema>): Promise<SaveDayResult> {
  if (input.date.getTime() > todayUtc().getTime()) return { ok: false, message: "You can't log a future date" };

  const key = formatDateKey(input.date);
  const ctx = await getLineContext(userId);
  const existing = await getWorkLogByDate(userId, input.date);
  const before = toWriteDay(key, existing, ctx);
  if (before.text !== input.base) return { ok: true, saved: false, day: before };

  const weekend = input.date.getUTCDay() === 0 || input.date.getUTCDay() === 6;
  if (!existing && weekend) return { ok: false, message: "Work logs can only be created on weekdays" };
  if (!existing && !input.text.trim()) return { ok: false, message: "Write a line first" };

  const lines = contextFor(ctx, before.meetings);
  const was = parseDay(before.text, lines);
  const now = parseDay(input.text, lines);
  const tooLong = [...now.meetings, ...now.tickets].find((item) => item.text.length > 20_000);
  if (tooLong || joinOther(now.other).length > 20_000) return { ok: false, message: "One of the lines is too long. Keep each under 20,000 characters" };
  if (now.meetings.some((meeting) => meeting.name.length > 120)) return { ok: false, message: "A meeting name is too long" };
  if (now.links.some((link) => link.length > 2000)) return { ok: false, message: "One of the links is too long" };

  const log = existing ?? (await getOrCreateWorkLog(userId, input.date, undefined, now.dayType));

  if (log.dayType !== now.dayType) {
    await updateWorkLogDetails(userId, log.id, {
      dayType: now.dayType,
      // "Holiday" as a title only made sense for the old day type.
      ...(AUTO_TITLES.has(log.title) ? { title: DEFAULT_TITLE[now.dayType] } : {}),
    });
  }

  // Everything new or changed first, removals last: if a write fails midway, nothing is lost.
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  for (const meeting of now.meetings) {
    const old = was.meetings.find((item) => same(item.name, meeting.name));
    if (old?.text === meeting.text) continue;
    const [card, ...repeats] = log.meetings.filter((item) => same(item.name, meeting.name));
    if (!card) {
      await addMeeting(userId, log.id, meeting.name, meeting.text);
      continue;
    }
    await updateMeeting(userId, card.id, { notes: meeting.text });
    // Two cards with one name read as one line; its text now lives on the first.
    for (const repeat of repeats) if (repeat.notes.trim()) await updateMeeting(userId, repeat.id, { notes: "" });
  }

  const titles = new Map(ctx.tickets.map((ticket) => [ticket.key, ticket]));
  for (const ticket of now.tickets) {
    const saved = before.tickets[ticket.key];
    const current = titles.get(ticket.key)?.status;
    const status = ticketStatusFor(ticket.text, { picked: input.statuses[ticket.key], saved, current });
    if (saved && saved.text === ticket.text && saved.status === status) continue;
    const attached = await upsertTicketForWorkLog(userId, { workLogId: log.id, ticketKey: ticket.key, status });
    if (!attached) continue;
    await addTicketWorkUpdate(userId, {
      workLogId: log.id,
      ticketId: attached.ticket.id,
      description: ticket.text,
      status,
      // Filling in an old day, or rewording a line, must not move a ticket that has moved on since.
      keepTicketStatus: status === (saved?.status ?? current) || (await hasLaterUpdate(userId, attached.ticket.id, input.date)),
    });
  }

  if (joinOther(now.other) !== joinOther(was.other)) await saveLearningNotesRow(userId, log.id, joinOther(now.other));
  for (const url of now.links) if (!was.links.includes(url)) await addLinkAttachment(userId, log.id, { url });

  for (const meeting of was.meetings) {
    if (now.meetings.some((item) => same(item.name, meeting.name))) continue;
    for (const card of log.meetings.filter((item) => same(item.name, meeting.name))) {
      // A default card, or one with linked minutes, stays; only its notes go.
      if (card.isDefault || card.minutes.length) await updateMeeting(userId, card.id, { notes: "" });
      else await deleteMeeting(userId, card.id);
    }
  }
  if (ctx.ticketsEnabled) {
    for (const update of log.ticketUpdates) {
      if (!now.tickets.some((ticket) => ticket.key === update.ticket.ticketId)) await detachTicketFromWorkLog(userId, log.id, update.ticket.id);
    }
  }
  for (const item of log.attachments) {
    if (item.kind === "Link" && item.url && !now.links.includes(item.url)) await deleteAttachmentRow(userId, item.id);
  }

  await touchWorkLog(log.id);
  const after = await getWorkLogByDate(userId, input.date);
  return { ok: true, saved: true, created: !existing, day: toWriteDay(key, after, await getLineContext(userId)) };
}

/** Is there work on this ticket on a day after `date`? */
async function hasLaterUpdate(userId: string, ticketId: string, date: Date): Promise<boolean> {
  const later = await prisma.ticketWorkUpdate.findFirst({
    where: { userId, ticketId, workLog: { date: { gt: date } } },
    select: { id: true },
  });
  return later !== null;
}
