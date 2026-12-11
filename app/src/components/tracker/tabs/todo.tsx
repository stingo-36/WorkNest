"use client";

import { useMemo, useState } from "react";
import { FinishedGroup, type TrackerEntry, byCompleted, byDue, byNeed, isOpen, matches, needsYou } from "@/components/tracker/kit";
import { EntryRow, FinishedRow } from "@/components/tracker/rows";

/** Rows shown before "Show N more". */
const TODAY_SHOWN = 6;
const COMING_SHOWN = 8;

/**
 * The Tracker's first tab: what needs you today beside what's coming, then the
 * finished line. The overview panels it had for a day (2026-12-11) moved to the
 * Dashboard page; the Completed chart was removed (owner).
 */
export function TodoList({ entries, today, needle, justAdded, onOpen }: {
  /** Work to-dos and follow-ups. */
  entries: TrackerEntry[];
  today: string;
  needle: string;
  justAdded: string | null;
  onOpen: (entry: TrackerEntry) => void;
}) {
  const [allToday, setAllToday] = useState(false);
  const [allComing, setAllComing] = useState(false);

  const groups = useMemo(() => {
    const next = { late: [] as TrackerEntry[], today: [] as TrackerEntry[], follow: [] as TrackerEntry[], coming: [] as TrackerEntry[], done: [] as TrackerEntry[] };
    for (const entry of entries) {
      if (!matches(entry, needle)) continue;
      if (needsYou(entry, today)) {
        if (entry.kind === "FollowUp") next.follow.push(entry);
        else if (entry.dueDate && entry.dueDate < today) next.late.push(entry);
        else next.today.push(entry);
      } else if (!isOpen(entry)) { if (entry.kind === "Task") next.done.push(entry); }
      // Dated follow-ups (a future reminder) and every open to-do, dated or not.
      else if (entry.dueDate || entry.kind === "Task") next.coming.push(entry);
    }
    next.late.sort(byDue);
    next.today.sort(byNeed);
    next.follow.sort(byNeed);
    next.coming.sort(byDue);
    next.done.sort(byCompleted);
    return next;
  }, [entries, today, needle]);

  const needs = [...groups.late, ...groups.today, ...groups.follow];
  // The first few, plus the to-do you just added wherever it sorts: it never lands out of sight.
  const cut = (list: TrackerEntry[], limit: number, all: boolean) => (all || needle ? list : list.filter((entry, index) => index < limit || entry.id === justAdded));
  const shownNeeds = cut(needs, TODAY_SHOWN, allToday);
  const shownComing = cut(groups.coming, COMING_SHOWN, allComing);
  const row = (entry: TrackerEntry, small = false) => <EntryRow key={entry.id} entry={entry} today={today} small={small} highlight={entry.id === justAdded} onOpen={() => onOpen(entry)} />;

  return (
    <div className="min-w-0">
      <div className="tkd-cols">
        <section aria-labelledby="tkd-today" className="tkd-panel tkd-main">
          <div className="tkd-head"><h2 id="tkd-today">Today</h2></div>
          {needs.length ? <ol>{shownNeeds.map((entry) => row(entry))}</ol> : <p className="tkd-empty">{needle ? "Nothing here matches." : "Nothing needs you right now."}</p>}
          <More hidden={needs.length - shownNeeds.length} open={allToday && !needle && needs.length > TODAY_SHOWN} onToggle={() => setAllToday(!allToday)} />
        </section>
        <section aria-labelledby="tkd-coming" className="tkd-panel tkd-main">
          <div className="tkd-head"><h2 id="tkd-coming">Coming up</h2></div>
          {groups.coming.length ? <ol>{shownComing.map((entry) => row(entry, true))}</ol> : <p className="tkd-empty">{needle ? "Nothing here matches." : "Nothing scheduled. Add a to-do with a date above."}</p>}
          <More hidden={groups.coming.length - shownComing.length} open={allComing && !needle && groups.coming.length > COMING_SHOWN} onToggle={() => setAllComing(!allComing)} />
        </section>
      </div>
      <FinishedGroup verb="done" entries={groups.done} today={today} needle={needle} render={(entry) => <FinishedRow key={entry.id} entry={entry} onOpen={() => onOpen(entry)} />} />
    </div>
  );
}

function More({ hidden, open, onToggle }: { hidden: number; open: boolean; onToggle: () => void }) {
  if (hidden <= 0 && !open) return null;
  return <button type="button" onClick={onToggle} className="tkd-link">{open ? "Show fewer" : `Show ${hidden} more`}</button>;
}
