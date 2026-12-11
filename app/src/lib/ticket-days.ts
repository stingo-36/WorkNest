import { format } from "date-fns";

/**
 * Day arithmetic for tickets, shared by the query and the board. An update counts
 * on its work log's day; one written on the Tickets page counts on the day it was
 * written. Pure, no `server-only`.
 */
export type TicketStamp = { createdAt: string; /** The work log's date, ISO. */ logDate: string | null };

export function dayOf(value: string | Date) {
  const date = new Date(value);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

const nextDay = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);

export function stampDay({ createdAt, logDate }: TicketStamp) {
  if (!logDate) return dayOf(createdAt);
  // A log's date is a calendar day stored at UTC midnight: read the day, not the instant.
  const [year, month, day] = logDate.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** Newest day first, then the one written last. */
export function newestFirst(a: TicketStamp, b: TicketStamp) {
  return stampDay(b).getTime() - stampDay(a).getTime() || b.createdAt.localeCompare(a.createdAt);
}

/** Weekdays from start to end (inclusive), minus days marked Holiday / Leave (YYYY-MM-DD). */
export function countWorkingDays(start: Date, end: Date, daysOff: ReadonlySet<string>) {
  let working = 0;
  let skipped = 0;
  for (let day = new Date(start); day <= end; day = nextDay(day)) {
    if (day.getDay() === 0 || day.getDay() === 6) continue;
    if (daysOff.has(format(day, "yyyy-MM-dd"))) skipped += 1;
    else working += 1;
  }
  return { working, skipped };
}

/** Working days without an update before an open ticket is called quiet. */
const QUIET_AFTER = 5;

/** "Updated today", "3 days ago", or "Quiet for 8 days" once five working days have gone by. */
export function ticketAge(last: TicketStamp | null, createdAt: string, daysOff: ReadonlySet<string>) {
  const from = last ? stampDay(last) : dayOf(createdAt);
  const today = dayOf(new Date());
  const days = Math.round((today.getTime() - from.getTime()) / 86_400_000);
  if (countWorkingDays(nextDay(from), today, daysOff).working >= QUIET_AFTER) return { quiet: true, label: `Quiet for ${days} days` };
  if (!last) return { quiet: false, label: "No updates yet" };
  return { quiet: false, label: days < 1 ? "Updated today" : days === 1 ? "Yesterday" : `${days} days ago` };
}
