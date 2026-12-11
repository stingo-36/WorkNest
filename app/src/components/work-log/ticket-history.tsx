"use client";

import { format } from "date-fns";

import { TICKET_STATUS_LABELS } from "@/components/ui/ticket-status-badge";
import { MarkdownContent } from "@/components/work-log/markdown-editor";
import type { HistoryEntry } from "@/components/work-log/types";

/** A ticket's other updates in the editor, newest first, each with the status it had at the time. */
export function TicketHistory({ entries, loading = false }: { entries: HistoryEntry[] | null; loading?: boolean }) {
  if (loading && !entries) return <p className="lg-empty">Loading previous updates…</p>;
  if (!entries?.length) return <p className="lg-empty">No previous updates. This is the first entry for this ticket.</p>;
  return (
    <ol className="lg-history" tabIndex={0} aria-label="Previous updates">
      {entries.map((entry) => {
        const at = entry.workLog?.date ?? entry.createdAt;
        return (
          <li key={entry.id}>
            <time dateTime={at.toISOString()} title={format(at, "EEEE d MMMM yyyy")}>{format(at, "d MMM")}</time>
            <div className="min-w-0">
              {entry.description.trim() ? <MarkdownContent value={entry.description} /> : <p>No work recorded.</p>}
              <small>{TICKET_STATUS_LABELS[entry.status]}, {entry.workLog ? entry.workLog.title : `ticket update at ${format(entry.createdAt, "HH:mm")}`}</small>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
