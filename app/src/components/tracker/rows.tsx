"use client";

import { addBusinessDays, addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { rescheduleFollowUp } from "@/actions/follow-ups";
import { cn } from "@/components/cn";
import { ActionPill, DeleteEntry, DoneCircle, FavouriteToggle, LatestLine, NudgePill, type TrackerEntry, ago, dayLabel, followStateOf, isOpen, markDone, needsYou, plural, useRun } from "@/components/tracker/kit";

/** "1 day late", "Today", "Time to ping Ashwini", "Ashwini replied 2d ago", "Mon 14 Dec". */
export function statusLine(entry: TrackerEntry, today: string): { text: string; late: boolean } {
  if (!isOpen(entry)) return { text: entry.completedAt ? `Done ${format(parseISO(entry.completedAt), "EEE d MMM")}` : "Done", late: false };
  if (entry.kind === "FollowUp") {
    const person = entry.person ?? "someone";
    if (followStateOf(entry) === "replied") return { text: `${entry.person ?? "Someone"} replied ${ago(entry.updates[0]!.occurredAt, today)}`, late: false };
    return { text: needsYou(entry, today) ? `Time to ping ${person}` : entry.dueDate ? `Ping ${person} ${dayLabel(entry.dueDate)}` : `Waiting on ${person}`, late: false };
  }
  if (!entry.dueDate) return { text: "No date", late: false };
  const days = differenceInCalendarDays(parseISO(today), parseISO(entry.dueDate));
  if (days > 0) return { text: `${days} ${plural(days, "day")} late`, late: true };
  return { text: days === 0 ? "Today" : dayLabel(entry.dueDate), late: false };
}

/** Puts a late or due-today to-do on the next working day, in one press. */
function MoveOn({ entry, today }: { entry: TrackerEntry; today: string }) {
  const { run, pending } = useRun();
  const start = parseISO(today);
  const next = addBusinessDays(start, 1);
  const day = format(next, "yyyy-MM-dd") === format(addDays(start, 1), "yyyy-MM-dd") ? "tomorrow" : format(next, "EEEE");
  return (
    <button type="button" disabled={pending} aria-label={`Move to ${day}: ${entry.subject}`} onClick={() => run(() => rescheduleFollowUp({ followUpId: entry.id, dueDate: format(next, "yyyy-MM-dd") }), `Moved to ${day}`)} className="tkd-link" suppressHydrationWarning>
      Move to {day}
    </button>
  );
}

/**
 * A dashboard row (calm dashboard, 2026-12-11): tick, title (opens the entry), what
 * it needs, then its one action. `small` (Coming up) keeps the title and puts the
 * day on the right. Star and delete show on hover from md; on phones they are in
 * the entry's window, and a starred row keeps its star.
 */
export function EntryRow({ entry, today, small = false, highlight = false, onOpen }: { entry: TrackerEntry; today: string; small?: boolean; highlight?: boolean; onOpen: () => void }) {
  const status = statusLine(entry, today);
  const replied = entry.kind === "FollowUp" && isOpen(entry) && followStateOf(entry) === "replied";
  const needs = needsYou(entry, today);
  return (
    <li data-new={highlight || undefined} data-small={small || undefined} className="tkd-row group">
      <DoneCircle entry={entry} />
      <div className="min-w-0">
        <button type="button" onClick={onOpen} className={cn("tkd-title tap-area", !isOpen(entry) && "text-text-muted line-through")}>{entry.subject}</button>
        {small ? null : (
          <>
            <p className={cn("tkd-status", status.late && "tkd-late")} suppressHydrationWarning>{status.text}{entry.ticketKey ? ` · ${entry.ticketKey}` : ""}</p>
            <LatestLine entry={entry} />
          </>
        )}
      </div>
      <div className="tkd-acts">
        <span className="tkd-quiet" data-on={entry.pinned || undefined}><FavouriteToggle entry={entry} /></span>
        <span className="tkd-quiet"><DeleteEntry entry={entry} /></span>
        {small ? <span className="tkd-when" suppressHydrationWarning>{entry.kind === "FollowUp" && entry.person ? `${entry.person} · ` : ""}{entry.dueDate ? format(parseISO(entry.dueDate), "EEE d MMM") : "No date"}</span>
          : replied ? <><ActionPill label="Done" action={markDone(entry)} success="Closed" /><button type="button" onClick={onOpen} aria-label={`Reply: ${entry.subject}`} className="tkd-btn">Reply</button></>
          : entry.kind === "FollowUp" ? (needs ? <NudgePill entry={entry} ink /> : null)
          : needs ? <MoveOn entry={entry} today={today} /> : null}
      </div>
    </li>
  );
}

/** A finished entry: tick to reopen, title, the day it was finished. */
export function FinishedRow({ entry, onOpen }: { entry: TrackerEntry; onOpen: () => void }) {
  return (
    <li data-small="" className="tkd-row group">
      <DoneCircle entry={entry} />
      <button type="button" onClick={onOpen} className="tkd-title tap-area text-text-muted">{entry.personal ? entry.subject.split("\n")[0] : entry.subject}</button>
      <div className="tkd-acts">
        <span className="tkd-quiet"><DeleteEntry entry={entry} /></span>
        <span className="tkd-when" suppressHydrationWarning>{entry.person ? `${entry.person} · ` : ""}{entry.completedAt ? format(parseISO(entry.completedAt), "d MMM") : ""}</span>
      </div>
    </li>
  );
}
