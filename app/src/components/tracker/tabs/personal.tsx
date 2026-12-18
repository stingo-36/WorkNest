"use client";

import { Pencil } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/components/cn";
import { ChecklistBody } from "@/components/tracker/checklist-body";
import { MarkdownText } from "@/components/tracker/markdown-text";
import { PersonalTodoEditor } from "@/components/tracker/entry-dialog";
import { CopyEntry, DeleteEntry, DoneCircle, Empty, FavouriteToggle, FinishedGroup, LatestLine, type TrackerEntry, byCompleted, important, isOpen, matches, splitSticky } from "@/components/tracker/kit";
import { FinishedRow, statusLine } from "@/components/tracker/rows";

/**
 * Personal to-dos in one compact list (2026-12-11; big sheets before, sticky notes
 * before that): favourites first, then the soonest date, then the newest.
 * Finished ones fold into the usual collapsed line.
 */
export function PersonalBoard({ entries, today, needle, onOpen }: { entries: TrackerEntry[]; today: string; needle: string; onOpen: (entry: TrackerEntry) => void }) {
  const { open, done } = useMemo(() => {
    const groups = { open: [] as TrackerEntry[], done: [] as TrackerEntry[] };
    for (const entry of entries) {
      if (!matches(entry, needle)) continue;
      (isOpen(entry) ? groups.open : groups.done).push(entry);
    }
    groups.open.sort((a, b) => important(a, b) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || b.createdAt.localeCompare(a.createdAt));
    groups.done.sort(byCompleted);
    return groups;
  }, [entries, needle]);

  return (
    <div className="min-w-0">
      {open.length ? (
        <ol className="tkd-panel tkd-mines">{open.map((entry) => <PersonalRow key={entry.id} entry={entry} today={today} onOpen={() => onOpen(entry)} />)}</ol>
      ) : (
        <Empty>{needle ? "Nothing matches." : "No personal to-dos. Add one above. They stay out of Work Logs."}</Empty>
      )}
      <FinishedGroup verb="done" entries={done} today={today} needle={needle} render={(entry) => <FinishedRow key={entry.id} entry={entry} onOpen={() => onOpen(entry)} />} />
    </div>
  );
}

/** Body lines and items shown in a row; the rest are in the entry. */
const ROW_LINES = 6;

function PersonalRow({ entry, today, onOpen }: { entry: TrackerEntry; today: string; onOpen: () => void }) {
  const due = entry.dueDate ? statusLine(entry, today) : null;
  const { title, body } = splitSticky(entry.subject);
  const [editing, setEditing] = useState(false);
  if (editing) return <li className="p-4 md:px-5"><PersonalTodoEditor entry={entry} onDone={() => setEditing(false)} /></li>;
  return (
    <li className="tkd-mine group">
      <DoneCircle entry={entry} />
      <div className="min-w-0">
        {title ? <button type="button" onClick={onOpen} className="tkd-title block w-full cursor-pointer text-left"><MarkdownText text={title} inline /></button> : null}
        {/* Items tick here; the pencil edits them. */}
        <ChecklistBody entry={entry} limit={ROW_LINES} onOpen={onOpen} />
        <LatestLine entry={entry} />
        {due ? <p className={cn("tkd-status", due.late && "tkd-late")} suppressHydrationWarning>{due.text}</p> : null}
      </div>
      <span className="tkd-mine-acts">
        <DeleteEntry entry={entry} />
        <CopyEntry entry={entry} />
        <button type="button" aria-label={`Edit: ${title || body}`} title="Edit" onClick={() => setEditing(true)} className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-text-subtle transition-colors duration-150 hover:bg-surface-2 hover:text-text">
          <Pencil className="size-4.5" strokeWidth={1.8} aria-hidden="true" />
        </button>
        <FavouriteToggle entry={entry} />
      </span>
    </li>
  );
}
