import { addDays, format, isWeekend, startOfDay } from "date-fns";

import { listTrackerForRange } from "@/actions/follow-ups";
import { DayWriter, type SprintDay } from "@/components/work-log/day-writer";
import { getAiSettings } from "@/lib/ai-settings";
import { getLineContext, toWriteDay } from "@/lib/day-write";
import { trackerOnDay } from "@/lib/day-tracker";
import { requireUserId } from "@/lib/session";
import { getSprint } from "@/lib/sprint";
import { getUserSettings } from "@/lib/user-settings";
import { formatDateKey, getWorkLogsBetween } from "@/lib/worklogs";

export const metadata = { title: "Work Logs" };

/** "9 to 22 December", "25 November to 8 December". */
const rangeLabel = (start: Date, end: Date) => `${format(start, start.getMonth() === end.getMonth() ? "d" : "d MMMM")} to ${format(end, "d MMMM")}`;

/**
 * Work Logs ("write it in one go", 2026-12-10): the open day as text, then the
 * sprint's days. `?day=YYYY-MM-DD` picks the open day (the page keeps it in
 * sync) and with it the sprint; the ‹ › arrows step between sprints (owner,
 * 2026-10-15). The sprint calendar lives in `lib/sprint.ts`, so do not re-derive it here.
 */
export default async function WorkLogsPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const [{ day: dayParam }, userId] = await Promise.all([searchParams, requireUserId()]);
  const { sprint: config } = await getUserSettings(userId);
  // One `today` for the whole render, so "today" cannot land on two days at midnight.
  const today = startOfDay(new Date());
  const current = getSprint(today, config);
  // The sprint holding `?day=`; future sprints fall back to the current one.
  const requested = dayParam && /^\d{4}-\d{2}-\d{2}$/.test(dayParam) ? new Date(`${dayParam}T00:00:00`) : null;
  const asked = requested && !Number.isNaN(requested.getTime()) ? getSprint(requested, config) : current;
  const sprint = asked.offset > current.offset ? current : asked;
  const isCurrent = sprint.offset === current.offset;
  const dayKey = (date: Date) => format(date, "yyyy-MM-dd");

  // The calendar days as UTC midnights, the form `WorkLog.date` is stored in.
  const stored = (date: Date) => new Date(`${dayKey(date)}T00:00:00.000Z`);
  const [logs, context, trackerResult, ai] = await Promise.all([
    getWorkLogsBetween(userId, stored(sprint.start), stored(sprint.end)),
    getLineContext(userId),
    listTrackerForRange({ from: sprint.start, to: addDays(sprint.end, 1) }),
    getAiSettings(userId),
  ]);
  const byDay = new Map(logs.map((log) => [formatDateKey(log.date), log]));
  const entries = trackerResult.ok ? trackerResult.data : [];

  const weekdays = Array.from({ length: config.days }, (_, index) => addDays(sprint.start, index)).filter((day) => !isWeekend(day));
  const days = weekdays.map((day, index): SprintDay => {
    const key = dayKey(day);
    const isFuture = day > today;
    return {
      key,
      number: format(day, "d"),
      weekday: format(day, "EEE"),
      name: format(day, "EEEE d MMMM"),
      isToday: key === dayKey(today),
      isFuture,
      isLast: index === weekdays.length - 1,
      write: isFuture ? null : toWriteDay(key, byDay.get(key) ?? null, context),
      tracker: trackerOnDay(entries, key, dayKey),
    };
  });

  // Open day: the URL's (when it's an openable day of this sprint), else today, else the latest past weekday.
  const openable = days.filter((day) => day.write);
  const initialDay = (openable.find((day) => day.key === dayParam) ?? openable.at(-1))?.key ?? null;

  const activeTickets = context.ticketsEnabled ? context.tickets.filter((ticket) => ticket.status !== "Done" && ticket.status !== "Released").slice(0, 5) : [];

  return (
    // Keyed by sprint so stepping between sprints resets the open day.
    <DayWriter
      key={dayKey(sprint.start)}
      userId={userId}
      days={days}
      initialDay={initialDay}
      context={context}
      aiOn={ai.aiOn}
      shortcuts={[
        ...activeTickets.map((ticket) => ({ insert: `${ticket.key} `, label: ticket.key, hint: ticket.title === ticket.key ? null : ticket.title })),
        ...context.meetings.slice(0, 3).map((name) => ({ insert: `${name}: `, label: name, hint: null })),
      ]}
      sprint={{
        title: isCurrent ? "This sprint" : sprint.offset === current.offset - 1 ? "Last sprint" : "Earlier sprint",
        range: rangeLabel(sprint.start, sprint.end),
        // Each arrow lands on the other sprint's last day (the page falls back to its latest openable day).
        prevHref: `/work-logs?day=${dayKey(addDays(sprint.start, -1))}`,
        nextHref: isCurrent ? null : sprint.offset + 1 === current.offset ? "/work-logs" : `/work-logs?day=${dayKey(addDays(sprint.end, config.days))}`,
      }}
    />
  );
}
