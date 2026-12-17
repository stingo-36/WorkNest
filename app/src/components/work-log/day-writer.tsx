"use client";

import { ArrowRight, Check, Link2, Paperclip, Pencil, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent, type MouseEvent } from "react";
import { flushSync } from "react-dom";

import { deleteWorkLog, deleteWorkLogAttachment, openWorkLogForDate, saveDay } from "@/actions/worklog";
import { setDayDraft, useDayDrafts } from "@/components/work-log/day-drafts";
import { DaySummary, plain, useDaySummaries } from "@/components/work-log/day-summary";
import { DayTrackerLists } from "@/components/work-log/day-tracker-lists";
import { DAY_LABEL, type DayType } from "@/components/work-log/day-type";
import { LineStarts } from "@/components/work-log/line-starts";
import { SprintStrip, tileLabel, type StripTile } from "@/components/work-log/sprint-strip";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { TICKET_STATUS_LABELS, TICKET_STATUS_ORDER } from "@/components/ui/ticket-status-badge";
import { toast } from "@/components/ui/toast";
import { findItem, parseDay, ticketStatusFor, type LineContext, type WriteDay } from "@/lib/day-lines";
import type { DayTracker } from "@/lib/day-tracker";
import type { WorkflowStatus } from "@/lib/workflow-status";

export type SprintDay = {
  /** YYYY-MM-DD */
  key: string;
  number: string;
  weekday: string;
  /** "Wednesday 9 December" */
  name: string;
  isToday: boolean;
  isFuture: boolean;
  isLast: boolean;
  /** null for a day that hasn't come yet. */
  write: WriteDay | null;
  tracker: DayTracker;
};

const MAX_FILE_BYTES = 10 * 1024 * 1024;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** The box as the panel shows it: what each line became, and what saving would take off. */
function readDay(text: string, saved: WriteDay, context: LineContext, picked: Record<string, WorkflowStatus>) {
  const ctx = { ...context, meetings: [...new Set([...saved.meetings, ...context.meetings])] };
  const now = parseDay(text, ctx);
  const was = parseDay(saved.text, ctx);
  const known = new Map(context.tickets.map((ticket) => [ticket.key, ticket]));
  const names = new Set(now.meetings.map((meeting) => meeting.name.toLowerCase()));
  return {
    now,
    tickets: now.tickets.map((ticket) => ({
      ...ticket,
      title: known.get(ticket.key)?.title ?? null,
      status: ticketStatusFor(ticket.text, { picked: picked[ticket.key], saved: saved.tickets[ticket.key], current: known.get(ticket.key)?.status }),
    })),
    // So a deleted line is never a surprise.
    removed: [
      ...was.tickets.filter((ticket) => !now.tickets.some((item) => item.key === ticket.key)).map((ticket) => ticket.key),
      ...was.meetings.filter((meeting) => !names.has(meeting.name.toLowerCase())).map((meeting) => meeting.name),
      ...(was.other.length > now.other.length ? [plural(was.other.length - now.other.length, "other line")] : []),
      ...was.links.filter((link) => !now.links.includes(link)).map((link) => link.replace(/^https?:\/\//i, "")),
    ],
  };
}

/**
 * Work Logs, "write it in one go" (2026-12-10): the open day is one text box,
 * a line per thing done, read live into tickets, meetings, other work and links
 * beside it (`lib/day-lines.ts`, no AI). One Save writes the lot. The sprint's
 * days sit on top (owner, 2026-12-10). A saved day is locked until it is double-clicked (or Edit
 * is pressed), so a stray key changes nothing. Minutes and formatting stay in the
 * full editor.
 */
export function DayWriter({
  userId,
  days,
  initialDay,
  context,
  aiOn,
  shortcuts,
  sprint,
}: {
  userId: string;
  days: SprintDay[];
  initialDay: string | null;
  context: LineContext;
  /** An AI key is set up (Profile or server). */
  aiOn: boolean;
  /** Line starts offered under the box: recent tickets and the default meetings. */
  shortcuts: Array<{ insert: string; label: string; hint: string | null }>;
  sprint: { title: string; range: string; prevHref: string; nextHref: string | null };
}) {
  const fieldId = useId();
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const [selected, setSelected] = useState(initialDay);
  // A save's own answer, used until the refreshed page brings the same or newer.
  const [fresh, setFresh] = useState<Record<string, WriteDay | undefined>>({});
  const [saving, startSaving] = useTransition();
  const drafts = useDayDrafts(userId);
  const summaries = useDaySummaries(aiOn);
  const router = useRouter();
  // The saved day being changed; the others stay locked.
  const [editing, setEditing] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);

  const stored = (day: SprintDay): WriteDay | null => {
    const newer = fresh[day.key];
    return newer && (newer.updatedAt ?? "") > (day.write?.updatedAt ?? "") ? newer : day.write;
  };

  const open = days.find((day) => day.key === selected && day.write) ?? null;
  const saved = open ? stored(open) : null;
  const draft = saved ? (drafts[saved.date] ?? null) : null;
  // Written on top of a version that has since changed (the full editor, Quick log, another tab).
  const stale = Boolean(draft && saved && draft.base !== saved.text);
  const text = draft?.text ?? saved?.text ?? "";
  const picked = draft?.statuses ?? {};

  const reading = saved ? readDay(text, saved, context, picked) : null;

  const statusChanged = reading?.tickets.some((ticket) => saved?.tickets[ticket.key] && saved.tickets[ticket.key].status !== ticket.status) ?? false;
  const dirty = saved !== null && (text !== saved.text || statusChanged);
  // Unsaved words from an earlier visit stay open; a day with nothing written has nothing to protect.
  const locked = Boolean(saved?.workLogId && saved.text) && editing !== saved?.date && !draft;
  const anyUnsaved = days.some((day) => isUnsaved(day));

  function isUnsaved(day: SprintDay) {
    const item = drafts[day.key];
    const current = stored(day);
    if (!item || !current) return false;
    return item.text !== current.text || Object.entries(item.statuses).some(([key, status]) => current.tickets[key] && current.tickets[key].status !== status);
  }

  // Drafts survive a reload, not a closed tab.
  useEffect(() => {
    if (!anyUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [anyUnsaved]);

  function write(next: { text?: string; statuses?: Record<string, WorkflowStatus>; base?: string }) {
    if (!saved) return;
    const draftNext = { base: next.base ?? draft?.base ?? saved.text, text: next.text ?? text, statuses: next.statuses ?? picked };
    const untouched = draftNext.text === saved.text && Object.keys(draftNext.statuses).length === 0;
    setDayDraft(userId, saved.date, untouched ? null : draftNext);
  }

  function select(key: string) {
    setSelected(key);
    setEditing(null);
    window.history.replaceState(null, "", `/work-logs?day=${key}`);
  }

  /** Save `body` as the open day. Nothing is cleared until the server has it. */
  function save(body: string, message: string, undo?: (result: { created: boolean; day: WriteDay }) => void) {
    if (!saved || !open || saving) return;
    const name = open.name;
    startSaving(async () => {
      const result = await saveDay({ date: saved.date, text: body, base: saved.text, statuses: picked }).catch(() => null);
      if (!result) {
        toast.error("Couldn’t save. Your text is still here, so try again.");
        return;
      }
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      const { day } = result.data;
      setFresh((current) => ({ ...current, [day.date]: day }));
      if (!result.data.saved) return; // The notice over the box explains, with both ways out.
      setDayDraft(userId, day.date, null);
      setEditing(null);
      if (day.workLogId && day.text && parseDayType(day.text) === "Work") void summaries.update(day.workLogId);
      const { created } = result.data;
      toast.success(`${name} ${message}`, undo ? { action: { label: "Undo", onClick: () => undo({ created, day }) } } : undefined);
    });
  }

  function markOff(dayType: Exclude<DayType, "Work">) {
    save(dayType, `marked as ${dayType.toLowerCase()}`, ({ created, day }) => {
      startSaving(async () => {
        // The day was empty before: take the log away again, or turn it back into an empty work day.
        const result = created && day.workLogId ? await deleteWorkLog({ workLogId: day.workLogId }) : await saveDay({ date: day.date, text: "", base: day.text });
        if (!result.ok) {
          toast.error(result.error.message);
          return;
        }
        setFresh((current) => ({ ...current, [day.date]: "day" in result.data ? result.data.day : undefined }));
      });
    });
  }

  /** Type into the box the way the keyboard would, so ⌘Z still works. */
  function insert(value: string) {
    boxRef.current?.focus();
    document.execCommand("insertText", false, value);
  }

  /**
   * A button under the box. A ticket or meeting the day already has is carried on
   * where it is, never started twice; anything else gets a new last line. A line
   * holding only "T-" or "M-" is taken over.
   */
  function startLine(value: string) {
    const box = boxRef.current;
    if (!box || !saved) return;
    box.focus();
    const unfinished = /(?:^|\n)[TM]-[ \t]*$/.exec(box.value);
    if (unfinished) {
      box.setSelectionRange(unfinished.index, box.value.length);
      document.execCommand("delete");
    }
    const item = findItem(box.value, value, { ...context, meetings: [...new Set([...saved.meetings, ...context.meetings])] });
    const at = item?.end ?? box.value.length;
    box.setSelectionRange(at, at);
    if (item) insert(item.bare ? " " : "\n  ");
    else insert(`${at && box.value[at - 1] !== "\n" ? "\n" : ""}${value}`);
  }

  function addLink(url: string) {
    const box = boxRef.current;
    if (!box) return;
    if (box.value.split("\n").some((line) => line.trim() === url)) {
      toast.success("That link is already in this day");
      return;
    }
    startLine(url);
  }

  /** Files are stored straight away: they have no line to wait for Save with. */
  async function attach(files: File[]) {
    if (!saved || uploading) return;
    const tooBig = files.find((file) => file.size > MAX_FILE_BYTES);
    if (tooBig) {
      toast.error(`“${tooBig.name}” is larger than 10 MB`);
      return;
    }
    setUploading(true);
    try {
      let workLogId = saved.workLogId;
      if (!workLogId) {
        const opened = await openWorkLogForDate({ date: saved.date });
        if (!opened.ok) {
          toast.error(opened.error.message);
          return;
        }
        workLogId = opened.data.id;
      }
      const form = new FormData();
      for (const file of files) form.append("files", file);
      const response = await fetch(`/api/work-logs/${workLogId}/attachments`, { method: "POST", body: form });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        toast.error(body.error ?? "Couldn’t attach the file. Try again.");
        return;
      }
      toast.success(files.length === 1 ? `${files[0].name} attached` : `${files.length} files attached`);
    } catch {
      toast.error("Couldn’t attach the file. Check your connection.");
    } finally {
      setUploading(false);
      router.refresh();
    }
  }

  async function removeFile(id: string) {
    const result = await deleteWorkLogAttachment({ attachmentId: id }).catch(() => null);
    setRemoving(null);
    if (!result?.ok) toast.error(result ? result.error.message : "Couldn’t remove the file. Try again.");
    else router.refresh();
  }

  /** Open the day for changes with the cursor at `at` (the end of a line). */
  function edit(at?: number) {
    const box = boxRef.current;
    if (!box || !saved || saving) return;
    // Rendered at once: Safari shows no cursor in a box that was read-only when it got focus.
    if (locked) flushSync(() => setEditing(saved.date));
    if (at !== undefined) box.setSelectionRange(at, at);
    box.focus();
  }

  /** Double-click anything in the day: the cursor goes to the line it came from. */
  function onDoubleClick(event: MouseEvent<HTMLElement>) {
    const target = event.target as Element;
    const box = boxRef.current;
    if (!box || !saved || target.closest("a, button, summary, .dw-note")) return;
    if (target === box) {
      // Without the word the browser selected, so the next key can't replace it.
      if (locked) edit(box.selectionEnd);
      return;
    }
    if (target.closest(".dw-sheet, select:not(:disabled)") && !locked) return;
    const item = target.closest<HTMLElement>("[data-line]");
    edit(item?.dataset.line ? endOfItem(item.dataset.line) : box.value.length);
  }

  /** Where the item that starts with `line` ends in the box. */
  function endOfItem(line: string) {
    const item = saved ? findItem(text, line, { ...context, meetings: [...new Set([...saved.meetings, ...context.meetings])] }) : null;
    if (item) return item.end;
    let at = 0;
    for (const row of text.split("\n")) {
      at += row.length;
      if (row.trim() === line.trim()) return at;
      at += 1;
    }
    return text.length;
  }

  /** Back to the saved day; the toast brings the words back. */
  function cancel() {
    if (!saved) return;
    const dropped = draft;
    const { date } = saved;
    setDayDraft(userId, date, null);
    setEditing(null);
    if (dropped && dirty) toast.success("Changes dropped", { action: { label: "Undo", onClick: () => setDayDraft(userId, date, dropped) } });
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    if (locked) {
      event.preventDefault();
      edit();
    } else if (event.metaKey || event.ctrlKey) {
      event.preventDefault();
      if (dirty) save(text, "saved");
    } else if (event.shiftKey) {
      // An indented line carries on the one above.
      event.preventDefault();
      insert("\n  ");
    }
  }

  const pastDays = days.filter((day) => !day.isFuture);
  const loggedCount = pastDays.filter((day) => stored(day)?.workLogId).length;
  const tiles = days.map((day): StripTile => {
    const write = stored(day);
    const dayType = write ? parseDayType(write.text) : "Work";
    return {
      key: day.key,
      number: day.number,
      weekday: day.weekday,
      name: day.isToday ? `${day.name}, today` : day.name,
      state: day.isFuture ? "future" : write?.workLogId ? "logged" : day.isToday ? "today" : "missing",
      label: day.isFuture ? (day.isLast ? "Last day" : "") : write?.workLogId ? tileLabel(Object.keys(context.ticketsEnabled ? write.tickets : {}), dayType) : "Nothing yet",
      unsaved: isUnsaved(day),
    };
  });

  const strip = (
    <SprintStrip
      title={sprint.title}
      detail={`${sprint.range}, ${loggedCount} of ${plural(pastDays.length, "day")} logged`}
      tiles={tiles}
      selected={open?.key ?? null}
      onSelect={select}
      prevHref={sprint.prevHref}
      nextHref={sprint.nextHref}
    />
  );

  if (!open || !saved || !reading) {
    return (
      <div className="dw">
        <h1 id="dw-title" className="dw-title">Work logs</h1>
        <p className="mt-2 mb-8 text-base text-text-muted">This sprint’s first workday hasn’t come yet.</p>
        {strip}
      </div>
    );
  }

  const { now, tickets, removed } = reading;
  const dayOff = now.dayType !== "Work";
  const empty = !dayOff && !now.tickets.length && !now.meetings.length && !now.other.length && !now.links.length;
  const { notes, followUps } = open.tracker;
  const counts = [
    dayOff && DAY_LABEL[now.dayType],
    tickets.length && plural(tickets.length, "ticket"),
    now.meetings.length && plural(now.meetings.length, "meeting"),
    notes.length && (notes.length === 1 ? "Minutes" : `${notes.length} minutes`),
    followUps.length && plural(followUps.length, "follow-up"),
    now.other.length && `${now.other.length} other`,
    now.links.length && plural(now.links.length, "link"),
  ].filter((count): count is string => Boolean(count));
  const dayNumber = days.indexOf(open) + 1;
  const when = open.isToday ? `Today, sprint day ${dayNumber} of ${days.length}` : `Sprint day ${dayNumber} of ${days.length}`;
  const canSave = dirty && !stale && (!empty || Boolean(saved.workLogId));

  return (
    <div className="dw">
      {strip}
      <header className="dw-head">
        <div className="min-w-0">
          <h1 id="dw-title" className="dw-title">{open.name}</h1>
          {saved.title ? <p className="mt-0.5 text-base text-text [overflow-wrap:anywhere]">{saved.title}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 text-sm text-text-muted">
          <p>{dirty ? "Not saved yet" : saved.workLogId ? `${when}, logged` : when}</p>
          {saved.workLogId ? (
            <p className="flex gap-x-5">
              <Link href={`/work-logs/${saved.workLogId}`} className="dw-link">Read full log</Link>
              <Link href={`/work-logs/${saved.workLogId}/edit`} className="dw-link">Full editor</Link>
            </p>
          ) : null}
        </div>
      </header>

      {stale ? (
        <div className="dw-notice" role="alert">
          <p>This day was changed somewhere else after you started writing.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="dw-btn" data-tone="plain" onClick={() => setDayDraft(userId, saved.date, null)}>Show the saved version</button>
            <button type="button" className="dw-btn" data-tone="plain" onClick={() => write({ base: saved.text })}>Keep my text</button>
          </div>
        </div>
      ) : null}

      <div className="dw-card" data-locked={locked || undefined} onDoubleClick={onDoubleClick}>
        <section className="dw-sheet" aria-label="Write the day">
          <label htmlFor={fieldId} className="text-sm text-text-muted">{locked ? "Saved. Double-click to edit." : "Write it like a message, one thing per line. Paste a link to attach it."}</label>
          <textarea
            ref={boxRef}
            id={fieldId}
            className="dw-box"
            value={text}
            maxLength={60_000}
            readOnly={saving || locked}
            placeholder={context.ticketsEnabled && shortcuts[0] ? `${shortcuts[0].insert.trim()} what you did` : "What did you do?"}
            aria-describedby={`${fieldId}-help`}
            onChange={(event) => write({ text: event.target.value })}
            onKeyDown={onKeyDown}
          />
          {locked ? (
            <div>
              <button type="button" className="dw-btn" data-tone="soft" onClick={() => edit(text.length)}><Pencil className="size-4" aria-hidden="true" /> Edit</button>
            </div>
          ) : (
            <LineStarts shortcuts={shortcuts} ticketsEnabled={context.ticketsEnabled} disabled={saving} uploading={uploading} onStart={startLine} onLink={addLink} onFiles={(files) => void attach(files)} />
          )}
          <p id={`${fieldId}-help`} className={locked ? "sr-only" : "text-xs text-text-muted max-md:hidden"}>{locked ? "Press Enter to edit." : "Shift + Enter carries on the same item. ⌘ or Ctrl + Enter saves."}</p>
        </section>

        <section className="dw-out" aria-labelledby={`${fieldId}-out`}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 id={`${fieldId}-out`} className="dw-h2">Your log</h2>
            {counts.length ? (
              <ul className="dw-counts" aria-label="On this day">{counts.map((count) => <li key={count}>{count}</li>)}</ul>
            ) : <p className="text-sm text-sidebar-muted">Empty</p>}
          </div>

          {saved.workLogId && !dayOff && (saved.text || saved.summary) ? (
            <DaySummary summary={saved.summary} writtenAt={saved.summaryGeneratedAt} stale={saved.summaryStale} aiOn={aiOn} job={summaries.jobs[saved.workLogId]} onUpdate={() => void summaries.update(saved.workLogId!, true)} />
          ) : null}
          {dayOff ? <p className="dw-blank">{now.dayType === "Holiday" ? "A holiday." : "A day of leave."} Delete that line to make it a work day.</p> : null}
          {empty ? <p className="dw-blank">{saved.workLogId && !dirty ? "Nothing written for this day yet." : "Start typing and your log appears here."}</p> : null}

          <div className="dw-tiles">
            {tickets.map((ticket) => (
              <div key={ticket.key} className="dw-tile" data-wide data-line={`${ticket.key} `}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <h3 className="dw-key"><span className="sr-only">Ticket </span>{ticket.key}</h3>
                  {ticket.title !== ticket.key ? <b className="min-w-0 flex-1 basis-32 [overflow-wrap:anywhere]">{ticket.title ?? "New ticket"}</b> : null}
                  <select
                    className="dw-status"
                    data-status={ticket.status}
                    aria-label={`Status of ${ticket.key}`}
                    value={ticket.status}
                    disabled={saving || locked}
                    onChange={(event) => write({ statuses: { ...picked, [ticket.key]: event.target.value as WorkflowStatus } })}
                  >
                    {TICKET_STATUS_ORDER.map((status) => <option key={status} value={status}>{TICKET_STATUS_LABELS[status]}</option>)}
                  </select>
                </div>
                <p>{ticket.text ? plain(ticket.text) : "Add a few words after the key."}</p>
              </div>
            ))}
            {now.meetings.length || notes.length ? <DayMeetings meetings={now.meetings} notes={notes} /> : null}
            {now.other.length ? (
              <div className="dw-tile">
                <h3>Other work</h3>
                <ul className="dw-bullets">{now.other.map((item, index) => <li key={index} data-line={item.split("\n", 1)[0]}>{plain(item)}</li>)}</ul>
              </div>
            ) : null}
            {now.links.length || saved.files.length ? (
              <div className="dw-tile">
                <h3>Attached</h3>
                <ul>
                  {now.links.map((link) => (
                    <li key={link} data-line={link} className="flex gap-2 py-1">
                      <Link2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <a href={link} target="_blank" rel="noreferrer" className="min-w-0 underline-offset-4 [overflow-wrap:anywhere] hover:underline">{link.replace(/^https?:\/\//i, "")}</a>
                    </li>
                  ))}
                  {saved.files.map((file) => (
                    <li key={file.id} className="flex items-center gap-2 py-1">
                      <Paperclip className="size-4 shrink-0" aria-hidden="true" />
                      <a href={`/api/attachments/${file.id}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 underline-offset-4 [overflow-wrap:anywhere] hover:underline">{file.name}</a>
                      {locked ? null : <button type="button" className="dw-x" aria-label={`Remove ${file.name}`} onClick={() => setRemoving(file)}><X className="size-4" aria-hidden="true" /></button>}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          {removed.length ? <p className="dw-removed"><b>Saving takes off:</b> {removed.join(", ")}</p> : null}

          <div className="dw-save">
            <button type="button" className="dw-btn" disabled={!canSave || saving} onClick={() => save(text, "saved")}>
              <Check className="size-4" aria-hidden="true" />
              {saving ? "Saving…" : saved.workLogId && !dirty ? "Saved" : open.isToday ? "Save today’s log" : "Save this log"}
            </button>
            {editing === saved.date || (draft && saved.workLogId && saved.text) ? <button type="button" className="dw-btn" data-tone="dark" disabled={saving} onClick={cancel}>Cancel</button> : null}
            {empty && !removed.length ? (
              <>
                <button type="button" className="dw-btn" data-tone="dark" disabled={saving} onClick={() => markOff("Holiday")}>Holiday</button>
                <button type="button" className="dw-btn" data-tone="dark" disabled={saving} onClick={() => markOff("Leave")}>Leave</button>
              </>
            ) : null}
            <p>{empty ? "Or mark it as a day off." : locked ? "Double-click to edit." : !dirty ? "Change any line, then save." : context.ticketsEnabled && tickets.length ? "“Merged”, “sent to QA” and “blocked” set the status." : ""}</p>
          </div>
        </section>
      </div>

      <ConfirmationDialog
        open={removing !== null}
        title="Remove this file?"
        description={removing ? `“${removing.name}” will be deleted from this day. This can’t be undone.` : undefined}
        confirmLabel="Remove file"
        destructive
        onConfirm={() => (removing ? removeFile(removing.id) : undefined)}
        onCancel={() => setRemoving(null)}
      />

      <DayTrackerLists tracker={open.tracker} />
    </div>
  );
}

/** Minutes written in the Tracker that day. Read here, edited there. */
/** Meetings and the day's minutes as one list: name on the left, what was said on the right. */
function DayMeetings({ meetings, notes }: { meetings: Array<{ name: string; text: string }>; notes: DayTracker["notes"] }) {
  return (
    <div className="dw-tile dw-meets" data-wide>
      <div className="dw-group-head">
        <h3>{meetings.length ? "Meetings" : "Minutes"}</h3>
        {notes.length ? <Link href="/tracker?view=notes">Open minutes <ArrowRight className="size-3.5" aria-hidden="true" /></Link> : null}
      </div>
      <ul>
        {meetings.map((meeting) => (
          <li key={meeting.name} className="dw-meet" data-line={`${meeting.name}: `}>
            <b>{meeting.name}</b>
            <p data-empty={meeting.text ? undefined : ""}>{meeting.text ? plain(meeting.text) : "Nothing written"}</p>
          </li>
        ))}
        {notes.map((note) => {
          const body = noteBody(note.subject, note.note);
          const tags = note.tags.map((tag) => `#${tag}`).join(" ");
          return (
            <li key={note.id} className="dw-meet dw-note">
              <b>{note.subject}{tags ? <span className="dw-tags">{tags}</span> : null}</b>
              <div>
                <span className="dw-kind">Minutes</span>
                {/* "Show all" only when the peek can't hold it all. */}
                {body && (body.length > 140 || body.includes("\n")) ? (
                  <details>
                    <summary><span className="dw-peek">{body.replace(/\s+/g, " ").slice(0, 300)}</span></summary>
                    <p>{body}</p>
                  </details>
                ) : body ? <p>{body}</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Pasted notes often open by repeating their own title. */
function noteBody(subject: string, note: string | null) {
  const [first, ...rest] = plain(note ?? "").trim().split("\n");
  return (first && subject.trim().toLowerCase().startsWith(first.trim().toLowerCase()) ? rest : [first, ...rest]).join("\n").trim();
}

/** Only the day type is needed for a tile, and it is always the first line. */
function parseDayType(text: string): DayType {
  const first = text.split("\n", 1)[0];
  return first === "Holiday" || first === "Leave" ? first : "Work";
}
