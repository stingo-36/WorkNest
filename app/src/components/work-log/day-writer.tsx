"use client";

import { Check, Link2, Paperclip } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent, type ReactNode } from "react";

import { deleteWorkLog, saveDay } from "@/actions/worklog";
import { setDayDraft, useDayDrafts } from "@/components/work-log/day-drafts";
import { DayTrackerLists } from "@/components/work-log/day-tracker-lists";
import { DAY_LABEL, type DayType } from "@/components/work-log/day-type";
import { SprintStrip, tileLabel, type StripTile } from "@/components/work-log/sprint-strip";
import { TICKET_STATUS_LABELS, TICKET_STATUS_ORDER } from "@/components/ui/ticket-status-badge";
import { toast } from "@/components/ui/toast";
import { parseDay, ticketStatusFor, type LineContext, type WriteDay } from "@/lib/day-lines";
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

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Markdown typed in the full editor, as plain words: the panel is a preview, not the reader. */
const plain = (text: string) => text.replace(/\*\*|__|`/g, "").replace(/^(\s*)[-*] /gm, "$1• ").replace(/^#+ /gm, "").replace(/\n{2,}/g, "\n");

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
 * days sit underneath. Files, minutes and formatting stay in the full editor.
 */
export function DayWriter({
  userId,
  days,
  initialDay,
  context,
  shortcuts,
  sprint,
}: {
  userId: string;
  days: SprintDay[];
  initialDay: string | null;
  context: LineContext;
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
  const markSaved = useSummaryRefresh();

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
    window.history.replaceState(null, "", `/work-logs?day=${key}`);
    // The tiles sit under the day, so bring its title back into view.
    const heading = document.getElementById("dw-title");
    if (heading && heading.getBoundingClientRect().top < 0) heading.scrollIntoView({ block: "start" });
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
      if (day.workLogId) markSaved(day.workLogId);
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
  function insert(value: string, atEnd = false) {
    const box = boxRef.current;
    if (!box) return;
    box.focus();
    if (atEnd) box.setSelectionRange(box.value.length, box.value.length);
    document.execCommand("insertText", false, value);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    if (event.metaKey || event.ctrlKey) {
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
  const counts = [
    dayOff && DAY_LABEL[now.dayType],
    tickets.length && plural(tickets.length, "ticket"),
    now.meetings.length && plural(now.meetings.length, "meeting"),
    now.other.length && `${now.other.length} other`,
    now.links.length && plural(now.links.length, "link"),
  ].filter(Boolean).join(", ");
  const dayNumber = days.indexOf(open) + 1;
  const when = open.isToday ? `Today, sprint day ${dayNumber} of ${days.length}` : `Sprint day ${dayNumber} of ${days.length}`;
  const canSave = dirty && !stale && (!empty || Boolean(saved.workLogId));

  return (
    <div className="dw">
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

      <div className="dw-card">
        <section className="dw-sheet" aria-label="Write the day">
          <label htmlFor={fieldId} className="text-sm text-text-muted">Write it like a message, one thing per line. Paste a link to attach it.</label>
          <textarea
            ref={boxRef}
            id={fieldId}
            className="dw-box"
            value={text}
            maxLength={60_000}
            readOnly={saving}
            placeholder={context.ticketsEnabled && shortcuts[0] ? `${shortcuts[0].insert.trim()} what you did` : "What did you do?"}
            aria-describedby={`${fieldId}-help`}
            onChange={(event) => write({ text: event.target.value })}
            onKeyDown={onKeyDown}
          />
          {shortcuts.length ? (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Start a line with">
              {shortcuts.map((item) => (
                <button
                  key={item.insert}
                  type="button"
                  className="dw-chip"
                  title={item.hint ?? undefined}
                  aria-label={`Start a line with ${item.label}${item.hint ? `, ${item.hint}` : ""}`}
                  disabled={saving}
                  onClick={() => insert(`${text.trim() && !text.endsWith("\n") ? "\n" : ""}${item.insert}`, true)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
          <p id={`${fieldId}-help`} className="text-xs text-text-muted max-md:hidden">Shift + Enter carries on the same item. ⌘ or Ctrl + Enter saves.</p>
        </section>

        <section className="dw-out" aria-labelledby={`${fieldId}-out`}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 id={`${fieldId}-out`} className="dw-h2">Your log</h2>
            <p className="text-sm text-sidebar-muted">{counts || "Empty"}</p>
          </div>

          {dayOff ? <p className="dw-blank">{now.dayType === "Holiday" ? "A holiday." : "A day of leave."} Delete that line to make it a work day.</p> : null}
          {empty ? <p className="dw-blank">{saved.workLogId && !dirty ? "Nothing written for this day yet." : "Start typing and your log appears here."}</p> : null}

          {tickets.length ? (
            <Group title="Tickets">
              {tickets.map((ticket) => (
                <li key={ticket.key}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="dw-key">{ticket.key}</span>
                    {ticket.title !== ticket.key ? <b className="min-w-0 flex-1 basis-32 [overflow-wrap:anywhere]">{ticket.title ?? "New ticket"}</b> : null}
                    <select
                      className="dw-status"
                      data-status={ticket.status}
                      aria-label={`Status of ${ticket.key}`}
                      value={ticket.status}
                      disabled={saving}
                      onChange={(event) => write({ statuses: { ...picked, [ticket.key]: event.target.value as WorkflowStatus } })}
                    >
                      {TICKET_STATUS_ORDER.map((status) => <option key={status} value={status}>{TICKET_STATUS_LABELS[status]}</option>)}
                    </select>
                  </div>
                  <p>{ticket.text ? plain(ticket.text) : "Add a few words after the key."}</p>
                </li>
              ))}
            </Group>
          ) : null}
          {now.meetings.length ? (
            <Group title="Meetings">
              {now.meetings.map((meeting) => <li key={meeting.name}><b>{meeting.name}</b>{meeting.text ? <p>{plain(meeting.text)}</p> : null}</li>)}
            </Group>
          ) : null}
          {now.other.length ? <Group title="Other work">{now.other.map((item, index) => <li key={index}><p>{plain(item)}</p></li>)}</Group> : null}
          {now.links.length ? (
            <Group title="Links">
              {now.links.map((link) => (
                <li key={link} className="flex gap-2.5">
                  <Link2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <a href={link} target="_blank" rel="noreferrer" className="min-w-0 underline-offset-4 [overflow-wrap:anywhere] hover:underline">{link.replace(/^https?:\/\//i, "")}</a>
                </li>
              ))}
            </Group>
          ) : null}
          {saved.files.length ? (
            <Group title="Files">
              {saved.files.map((file, index) => <li key={index} className="flex gap-2.5"><Paperclip className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span className="min-w-0 [overflow-wrap:anywhere]">{file}</span></li>)}
            </Group>
          ) : null}
          {removed.length ? <p className="dw-removed"><b>Saving takes off:</b> {removed.join(", ")}</p> : null}

          <div className="dw-save">
            <button type="button" className="dw-btn" disabled={!canSave || saving} onClick={() => save(text, "saved")}>
              <Check className="size-4" aria-hidden="true" />
              {saving ? "Saving…" : saved.workLogId && !dirty ? "Saved" : open.isToday ? "Save today’s log" : "Save this log"}
            </button>
            {empty && !removed.length ? (
              <>
                <button type="button" className="dw-btn" data-tone="dark" disabled={saving} onClick={() => markOff("Holiday")}>Holiday</button>
                <button type="button" className="dw-btn" data-tone="dark" disabled={saving} onClick={() => markOff("Leave")}>Leave</button>
              </>
            ) : null}
            <p>{empty ? "Or mark it as a day off." : !dirty ? "Change any line to edit it." : context.ticketsEnabled && tickets.length ? "“Merged”, “sent to QA” and “blocked” set the status." : ""}</p>
          </div>
        </section>
      </div>

      {strip}
      <DayTrackerLists tracker={open.tracker} />
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h3>{title}</h3>
      <ul>{children}</ul>
    </>
  );
}

/** Only the day type is needed for a tile, and it is always the first line. */
function parseDayType(text: string): DayType {
  const first = text.split("\n", 1)[0];
  return first === "Holiday" || first === "Leave" ? first : "Work";
}

/**
 * Same as leaving the full editor: once the user is done with the page, the AI
 * summary of each day they saved catches up in the background (the route skips
 * days whose text didn't change). Returns the function that marks a day.
 */
function useSummaryRefresh() {
  const saved = useRef(new Set<string>());
  useEffect(() => {
    const pending = saved.current;
    function send() {
      const body = JSON.stringify({ tzOffset: new Date().getTimezoneOffset() });
      for (const id of pending) navigator.sendBeacon(`/api/work-logs/${id}/ai-refresh`, new Blob([body], { type: "application/json" }));
      pending.clear();
    }
    window.addEventListener("pagehide", send);
    return () => {
      window.removeEventListener("pagehide", send);
      send();
    };
  }, []);
  return (workLogId: string) => void saved.current.add(workLogId);
}
