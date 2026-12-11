import { addDays, format, isWeekend, startOfDay } from "date-fns";

import { DashboardBoard, type DashboardData } from "@/components/dashboard/dashboard-board";
import { toTrackerEntry } from "@/components/tracker/to-entry";
import { DayType } from "@/generated/prisma/enums";
import { listContributions } from "@/lib/contributions";
import { nextStep } from "@/lib/contribution-steps";
import { listFollowUps } from "@/lib/follow-ups";
import { listNotes } from "@/lib/note-store";
import { requireUserId } from "@/lib/session";
import { getSprint } from "@/lib/sprint";
import { newestFirst, stampDay, ticketAge } from "@/lib/ticket-days";
import { listTickets } from "@/lib/tickets";
import { isArchived } from "@/lib/tracker-rules";
import { getUserSettings } from "@/lib/user-settings";
import { formatDateKey, getWorkLogsBetween, listDaysOff } from "@/lib/worklogs";

import "../tracker/tracker.css";
import "./dashboard.css";

export const metadata = { title: "Dashboard" };

const dayKey = (date: Date) => format(date, "yyyy-MM-dd");
/** A calendar day as UTC midnight, the form `WorkLog.date` is stored in. */
const stored = (date: Date) => new Date(`${dayKey(date)}T00:00:00.000Z`);

/**
 * The Dashboard (2026-12-11): what needs you across every section, then where each
 * section stands. It only reads; everything links to the page that owns it, except
 * a to-do, which can be ticked here.
 */
export default async function DashboardPage() {
  const userId = await requireUserId();
  const settings = await getUserSettings(userId);
  const today = startOfDay(new Date());
  const sprint = getSprint(today, settings.sprint);

  const [entries, logs, daysOff, tickets, contributions, notes] = await Promise.all([
    listFollowUps(userId),
    getWorkLogsBetween(userId, stored(sprint.start), stored(today)),
    listDaysOff(userId),
    settings.ticketsEnabled ? listTickets(userId, { take: 200 }) : null,
    listContributions(userId),
    listNotes(userId),
  ]);

  const weekdays = Array.from({ length: settings.sprint.days }, (_, index) => addDays(sprint.start, index)).filter((day) => !isWeekend(day));
  const logged = new Set(logs.map((log) => formatDateKey(log.date)));
  const log = logs.find((item) => formatDateKey(item.date) === dayKey(today));
  const off = new Set(daysOff);

  const data: DashboardData = {
    name: settings.name?.trim().split(/\s+/)[0] ?? null,
    serverToday: dayKey(today),
    sprint: { day: Math.max(1, weekdays.filter((day) => day <= today).length), total: weekdays.length },
    entries: entries
      .filter((entry) => entry.status !== "Done" && !isArchived(entry))
      .map((entry) => {
        const row = toTrackerEntry(entry);
        // Only who spoke last is read here, so the rest of the history stays on the server.
        return { ...row, updates: row.updates.slice(0, 1).map((update) => ({ ...update, doc: undefined })) };
      }),
    log: log
      ? {
          dayOff: log.dayType !== DayType.Work,
          tickets: log.ticketUpdates.map((update) => update.ticket.ticketId),
          meetings: log.meetings.filter((meeting) => meeting.notes.trim()).map((meeting) => meeting.name),
          other: Boolean(log.learningNotes.trim()),
        }
      : null,
    missing: weekdays.filter((day) => day < today && !logged.has(dayKey(day)) && !off.has(dayKey(day))).map(dayKey),
    tickets: tickets
      ? tickets.items
          .filter((ticket) => ticket.status !== "Done" && ticket.status !== "Released")
          .sort((a, b) => (a.lastUpdate && b.lastUpdate ? newestFirst(a.lastUpdate, b.lastUpdate) : Number(Boolean(b.lastUpdate)) - Number(Boolean(a.lastUpdate))))
          .map((ticket) => ({
            id: ticket.id,
            key: ticket.ticketId,
            title: ticket.title,
            status: ticket.status,
            age: ticketAge(ticket.lastUpdate, ticket.createdAt.toISOString(), off),
            day: ticket.lastUpdate ? dayKey(stampDay(ticket.lastUpdate)) : null,
          }))
      : null,
    contributions: contributions
      .map((row) => ({ id: row.id, title: row.title, module: row.module, next: nextStep(row) }))
      .filter((row) => row.next.group !== "done")
      .sort((a, b) => ORDER[a.next.group] - ORDER[b.next.group]),
    notes: notes.slice(0, 4).map((note) => ({ id: note.id, title: note.title, updatedAt: note.updatedAt.toISOString(), pages: note.sections.reduce((sum, section) => sum + section.pages.length, 0) })),
  };
  return <DashboardBoard data={data} />;
}

const ORDER = { replied: 0, you: 1, wait: 2, done: 3 };
