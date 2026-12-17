"use client";

import { format } from "date-fns";
import { Loader2, Pencil, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { createTicket, deleteTicketHistoryEntry, getTicket, updateTicket } from "@/actions/tickets";
import { MarkdownContent, MarkdownEditor } from "@/components/work-log/markdown-editor";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ProjectInput } from "@/components/ui/project-input";
import { TICKET_STATUS_LABELS } from "@/components/ui/ticket-status-badge";
import { toast } from "@/components/ui/toast";
import { countWorkingDays, dayOf, newestFirst, stampDay, type TicketStamp } from "@/lib/ticket-days";
import type { WorkflowStatus } from "@/lib/workflow-status";

export type TicketItem = {
  id: string;
  ticketId: string;
  title: string;
  projectName: string | null;
  status: WorkflowStatus;
  createdAt: string;
  /** The newest update, from a work log or written here. */
  lastUpdate: (TicketStamp & { id: string; body: string }) | null;
};

type TicketEntry = TicketStamp & {
  id: string;
  body: string;
  status: WorkflowStatus;
  /** Set when the update came from a work log; those can't be deleted here. */
  workLog: { id: string; title: string } | null;
};

/** The way a ticket moves; Blocked sits beside it, so it comes last. */
export const STATUS_FLOW: WorkflowStatus[] = ["InProgress", "SentToQA", "ReadyForProduction", "Released", "Done", "Blocked"];

const GLYPH: Record<WorkflowStatus, ReactNode> = {
  InProgress: <path d="M8 8V4.4A3.6 3.6 0 0 1 11.6 8Z" fill="currentColor" stroke="none" />,
  SentToQA: <path d="M8 4.4A3.6 3.6 0 0 1 8 11.6Z" fill="currentColor" stroke="none" />,
  ReadyForProduction: <path d="M8 8V4.4A3.6 3.6 0 1 1 4.4 8Z" fill="currentColor" stroke="none" />,
  Released: <circle cx="8" cy="8" r="3.6" fill="currentColor" stroke="none" />,
  Done: <path d="M5.2 8.2l2 2 3.6-4.2" />,
  Blocked: <path d="M5 8h6" />,
};

/** A status by shape, not hue: the ring fills up as the ticket moves on. Always beside its label. */
export function StatusGlyph({ status }: { status: WorkflowStatus }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <circle cx="8" cy="8" r="6.6" />
      {GLYPH[status]}
    </svg>
  );
}

function PanelTop({ ticketKey, onClose }: { ticketKey: string; onClose: () => void }) {
  return (
    <div className="tkb-panel-top">
      <span className="tkb-key">{ticketKey}</span>
      <button type="button" onClick={onClose} aria-label="Close" className="dw-arrow"><X className="size-4.5" aria-hidden="true" /></button>
    </div>
  );
}

/** Number, title and project: the same form creates a ticket and edits one. */
export function TicketForm({ ticket, onSaved, onCancel }: {
  /** Absent = a new ticket. */
  ticket?: TicketItem;
  onSaved: (saved: TicketItem) => void;
  onCancel: () => void;
}) {
  const [key, setKey] = useState(ticket?.ticketId ?? "");
  const [title, setTitle] = useState(ticket?.title ?? "");
  const [project, setProject] = useState(ticket?.projectName ?? "");
  const [error, setError] = useState<{ field?: "key" | "title"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const keyError = error?.field === "key" ? error.text : undefined;
  const titleError = error?.field === "title" ? error.text : undefined;

  async function save() {
    if (saving) return;
    if (!key.trim()) return setError({ field: "key", text: "Enter a ticket number." });
    if (!title.trim()) return setError({ field: "title", text: "Enter a ticket title." });
    setSaving(true);
    setError(null);
    const fields = { ticketKey: key.trim(), title: title.trim(), projectName: project.trim() };
    const result = ticket
      ? await updateTicket({ ticketId: ticket.id, ...fields })
      : await createTicket({ ...fields, status: "InProgress" });
    setSaving(false);
    if (!result.ok) {
      setError({ field: result.error.code === "CONFLICT" ? "key" : undefined, text: result.error.message });
      return;
    }
    const { id, ticketId, title: savedTitle, projectName, status, createdAt } = result.data;
    onSaved({ id, ticketId, title: savedTitle, projectName, status, createdAt: createdAt.toISOString(), lastUpdate: ticket?.lastUpdate ?? null });
    toast.success(ticket ? "Ticket details updated" : "Ticket created");
  }

  return (
    <form className="mt-4 flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <Field label="Ticket number" htmlFor="ticket-key" error={keyError}>
        <Input id="ticket-key" value={key} maxLength={ticket ? 80 : 64} autoComplete="off" autoFocus disabled={saving} aria-invalid={Boolean(keyError)} aria-describedby={keyError ? "ticket-key-error" : undefined} onChange={(event) => { setKey(event.target.value); setError(null); }} />
      </Field>
      <Field label="Title" htmlFor="ticket-title" error={titleError}>
        <Input id="ticket-title" value={title} maxLength={300} autoComplete="off" disabled={saving} aria-invalid={Boolean(titleError)} aria-describedby={titleError ? "ticket-title-error" : undefined} onChange={(event) => { setTitle(event.target.value); setError(null); }} />
      </Field>
      <Field label="Project or site (optional)" htmlFor="ticket-project">
        <ProjectInput id="ticket-project" value={project} disabled={saving} onValueChange={setProject} />
      </Field>
      {error && !error.field ? <p role="alert" className="text-sm font-medium text-danger">{error.text}</p> : null}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="dw-btn">{saving ? "Saving…" : ticket ? "Save details" : "Create ticket"}</button>
        <button type="button" disabled={saving} onClick={onCancel} className="dw-btn" data-tone="soft">Cancel</button>
      </div>
    </form>
  );
}

export function NewTicketPanel({ onCreated, onClose }: { onCreated: (ticket: TicketItem) => void; onClose: () => void }) {
  return (
    <>
      <PanelTop ticketKey="" onClose={onClose} />
      <h2>New ticket</h2>
      <TicketForm onSaved={onCreated} onCancel={onClose} />
    </>
  );
}

const SHOWN = 5;

/** The open ticket beside the board: what happened, newest first, and one place to add to it. */
export function TicketPanel({ ticket, daysOff, draft, onDraft, onRecord, onChange, onClose }: {
  ticket: TicketItem;
  /** Holiday / Leave days (YYYY-MM-DD), not counted as working days. */
  daysOff: ReadonlySet<string>;
  /** Unsaved text, kept by the board so looking at another ticket doesn't lose it. */
  draft: string;
  onDraft: (text: string) => void;
  /** Writes one history entry and sets the status; resolves false when it failed. */
  onRecord: (body: string, status: WorkflowStatus) => Promise<boolean>;
  onChange: (patch: Partial<TicketItem>) => void;
  onClose: () => void;
}) {
  const [entries, setEntries] = useState<TicketEntry[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState(false);
  // Null follows the ticket, so a card dragged to another column updates the pills too.
  const [pick, setPick] = useState<WorkflowStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Read again whenever the ticket gains or loses an update, here or from a drag on the board.
  const lastId = ticket.lastUpdate?.id;
  useEffect(() => {
    let cancelled = false;
    void getTicket(ticket.id).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setLoadError(result.error.message);
        return;
      }
      setLoadError("");
      setEntries([
        ...result.data.historyEntries.map((entry) => ({ id: entry.id, body: entry.body, status: entry.status, createdAt: entry.createdAt.toISOString(), logDate: null, workLog: null })),
        ...result.data.updates.map((update) => ({ id: update.id, body: update.description, status: update.status, createdAt: update.createdAt.toISOString(), logDate: update.workLog.date.toISOString(), workLog: { id: update.workLog.id, title: update.workLog.title } })),
      ].sort(newestFirst));
    });
    return () => { cancelled = true; };
  }, [ticket.id, lastId]);

  const openFor = useMemo(() => (entries ? openSpan(ticket, entries, daysOff) : null), [ticket, entries, daysOff]);
  const status = pick ?? ticket.status;
  const moved = status !== ticket.status;
  const text = draft.trim();

  async function save() {
    if ((!text && !moved) || saving) return;
    setSaving(true);
    const saved = await onRecord(text, status);
    setSaving(false);
    if (!saved) return;
    onDraft("");
    setPick(null);
    toast.success(moved ? `${ticket.ticketId} moved to ${TICKET_STATUS_LABELS[status]}` : "Update saved");
  }

  async function deleteEntry() {
    if (!deleteId) return;
    const result = await deleteTicketHistoryEntry({ ticketId: ticket.id, entryId: deleteId });
    if (!result.ok) {
      toast.error("Ticket update was not deleted", { description: result.error.message });
      return;
    }
    const rest = (entries ?? []).filter((entry) => entry.id !== deleteId);
    setEntries(rest);
    onChange({ lastUpdate: rest[0] ?? null });
    setDeleteId(null);
    toast.success("Ticket update deleted");
  }

  if (editing) {
    return (
      <>
        <PanelTop ticketKey={ticket.ticketId} onClose={onClose} />
        <h2>Edit details</h2>
        <TicketForm ticket={ticket} onSaved={({ ticketId, title, projectName }) => { onChange({ ticketId, title, projectName }); setEditing(false); }} onCancel={() => setEditing(false)} />
      </>
    );
  }

  const shown = showAll ? entries : entries?.slice(0, SHOWN);
  const older = (entries?.length ?? 0) - (shown?.length ?? 0);

  return (
    <>
      <PanelTop ticketKey={ticket.ticketId} onClose={onClose} />
      <h2>{ticket.title}</h2>
      <p className="mt-1 flex flex-wrap items-center gap-x-3.5 text-text-muted">
        <span>{ticket.projectName ?? "No project"}</span>
        {openFor ? <span>{openFor}</span> : null}
        <button type="button" onClick={() => setEditing(true)} className="dw-link cursor-pointer gap-1.5"><Pencil className="size-4" aria-hidden="true" />Edit details</button>
      </p>

      <section aria-label="History" className="mt-4">
        {loadError ? (
          <p role="alert" className="text-sm font-medium text-danger">History could not be loaded. {loadError}</p>
        ) : !entries ? (
          <p className="flex items-center gap-2 text-text-muted"><Loader2 className="size-4 animate-spin" aria-hidden="true" />Loading history…</p>
        ) : entries.length === 0 ? (
          <p className="text-text-muted">No updates yet.</p>
        ) : (
          <ol className="tkb-line">
            {shown?.map((entry, index) => {
              const day = format(stampDay(entry), "EEE d MMM");
              return (
                <li key={entry.id}>
                  <StatusGlyph status={entry.status} />
                  <div className="min-w-0">
                    <p className="flex flex-wrap gap-x-2.5 text-sm text-text-muted">
                      <b className="font-semibold text-text">{day}</b>
                      {entries[index + 1]?.status !== entry.status ? <span>{TICKET_STATUS_LABELS[entry.status]}</span> : <span className="sr-only">{TICKET_STATUS_LABELS[entry.status]}</span>}
                    </p>
                    {entry.body.trim() ? <MarkdownContent value={entry.body} className="text-base" /> : <p className="text-text-muted">Nothing written that day.</p>}
                  </div>
                  {entry.workLog ? (
                    <Link href={`/work-logs/${entry.workLog.id}`} title={entry.workLog.title} aria-label={`Open the work log for ${day}`} className="dw-link">Log</Link>
                  ) : (
                    <button type="button" onClick={() => setDeleteId(entry.id)} aria-label={`Delete the update from ${day}`} className="dw-link cursor-pointer gap-1.5"><Trash2 className="size-4" aria-hidden="true" />Delete</button>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {older > 0 ? <button type="button" onClick={() => setShowAll(true)} className="dw-link cursor-pointer">Show {older} older</button> : null}
      </section>

      <div className="tkb-write" onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); void save(); } }}>
        <MarkdownEditor id={`ticket-body-${ticket.id}`} compact value={draft} onChange={onDraft} ariaLabel="What changed on this ticket" placeholder="What changed?" minHeight="min-h-20" />
        <div role="group" aria-label="Status" className="flex flex-wrap gap-1.5">
          {STATUS_FLOW.map((option) => (
            <button key={option} type="button" aria-pressed={status === option} disabled={saving} onClick={() => setPick(option === ticket.status ? null : option)} className="tkb-pill">
              {TICKET_STATUS_LABELS[option]}
            </button>
          ))}
        </div>
        <button type="button" disabled={(!text && !moved) || saving} onClick={() => void save()} className="dw-btn">
          {saving ? "Saving…" : moved ? `${text ? "Save and move" : "Move"} to ${TICKET_STATUS_LABELS[status]}` : "Save update"}
        </button>
      </div>

      <ConfirmationDialog
        open={deleteId !== null}
        title="Delete this ticket update?"
        description="It is removed for good. The ticket's status and your work logs stay as they are."
        confirmLabel="Delete update"
        destructive
        onConfirm={deleteEntry}
        onCancel={() => setDeleteId(null)}
      />
    </>
  );
}

/**
 * From the first day In progress (else the day it was created) to the first day
 * Done (else today), in working days.
 */
function openSpan(ticket: TicketItem, entries: TicketEntry[], daysOff: ReadonlySet<string>) {
  const events = entries.map((entry) => ({ status: entry.status, day: stampDay(entry) })).reverse();
  const start = events.find((event) => event.status === "InProgress")?.day ?? dayOf(ticket.createdAt);
  const doneOn = ticket.status === "Done" ? events.find((event) => event.status === "Done" && event.day >= start)?.day : undefined;
  const { working, skipped } = countWorkingDays(start, doneOn ?? dayOf(new Date()), daysOff);
  const off = skipped ? `, not counting ${skipped} ${skipped === 1 ? "day" : "days"} off` : "";
  return `${ticket.status === "Done" ? "Done in" : "Open for"} ${working} working ${working === 1 ? "day" : "days"}${off}`;
}
