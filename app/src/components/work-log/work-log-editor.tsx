"use client";

import { ArrowLeft, Check, ChevronLeft, ChevronRight, ClipboardPaste, Eye } from "lucide-react";
import Link from "next/link";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { detachTicketFromWorkLog, saveTicketWorkUpdate, updateTicket, upsertTicketForWorkLog } from "@/actions/tickets";
import { updateWorkLog } from "@/actions/worklog";
import { Button } from "@/components/ui/button";
import { DAY_LABEL, DEFAULT_TITLE, type DayType } from "@/components/work-log/day-type";
import { DayTypeToggle } from "@/components/work-log/day-type-toggle";
import { useQuickLog } from "@/components/quick-log/quick-log";
import { MeetingSection } from "@/components/work-log/meeting-section";
import { SaveStatusIndicator, SaveStatusProvider, useSaveState, type SaveResult } from "@/components/work-log/save-status";
import { StepHeading } from "@/components/work-log/section-heading";
import { AttachmentsSection } from "@/components/work-log/attachments-section";
import { DayTodos, type DayTodo } from "@/components/work-log/day-todos";
import { LearningSection } from "@/components/work-log/learning-section";
import { TicketSearch } from "@/components/work-log/ticket-search";
import { TicketWorkCard } from "@/components/work-log/ticket-work-card";
import { toHistory, type EditorTicket, type EditorWorkLog, type HistoryEntry } from "@/components/work-log/types";
import { toast } from "@/components/ui/toast";
import type { WorkflowStatus } from "@/lib/workflow-status";

type TicketPayload = {
  id: string;
  ticketId: string;
  title: string;
  projectName?: string | null;
  status: WorkflowStatus;
  updatedAt: Date | string;
  currentUpdate?: { description: string; status: WorkflowStatus } | null;
  updates?: Array<{ id: string; description: string; status: WorkflowStatus; createdAt: Date | string; updatedAt: Date | string; workLog?: { id: string; title: string; date: Date | string } | null }>;
};

function toEditorTicket(input: TicketPayload): EditorTicket {
  return { id: input.id, ticketKey: input.ticketId, title: input.title, projectName: input.projectName ?? null, status: input.status, updatedAt: new Date(input.updatedAt), draft: input.currentUpdate ?? { description: "", status: input.status }, history: input.updates ? toHistory(input.updates) : null };
}

/** Auto-generated titles ("Daily Work Log", "Holiday", "Leave") aren't shown in the title field. */
const DEFAULT_TITLES = new Set<string>(Object.values(DEFAULT_TITLE));
const shownTitle = (stored: string) => (DEFAULT_TITLES.has(stored) ? "" : stored);

type AdjacentLog = { id: string; label: string } | null;

/** ‹ / › to the neighbouring work log; a dimmed square when there is none. */
function AdjacentLink({ log, direction }: { log: AdjacentLog; direction: "previous" | "next" }) {
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  if (!log) return <span className="lg-step" aria-hidden="true"><Icon /></span>;
  return (
    <Link href={`/work-logs/${log.id}/edit`} aria-label={`${direction === "previous" ? "Previous" : "Next"} work log: ${log.label}`} title={log.label} className="lg-step">
      <Icon aria-hidden="true" />
    </Link>
  );
}

/**
 * Leaving the editor (navigating away, closing or reloading the tab) asks the
 * server to refresh the AI summary and auto title in the background. The server
 * only calls the AI if the log's text changed since the last run, so opening a
 * log and leaving it untouched costs nothing. A beacon survives the page closing.
 */
function useAiRefreshOnLeave(workLogId: string, skipRef: React.RefObject<boolean>) {
  useEffect(() => {
    const mountedAt = Date.now();
    let sent = false;
    function send() {
      // React's dev double-mount unmounts at once — that isn't the user leaving.
      // Finish day hands the summary to the view page instead (no double AI run).
      if (sent || skipRef.current || Date.now() - mountedAt < 1000) return;
      sent = true;
      const body = new Blob([JSON.stringify({ tzOffset: new Date().getTimezoneOffset() })], { type: "application/json" });
      navigator.sendBeacon(`/api/work-logs/${workLogId}/ai-refresh`, body);
    }
    window.addEventListener("pagehide", send);
    return () => {
      window.removeEventListener("pagehide", send);
      send();
    };
  }, [workLogId, skipRef]);
}

export function WorkLogEditor({ workLog, relative, adjacent, ticketsEnabled, dayTodos }: { workLog: EditorWorkLog; relative: string; adjacent: { previous: AdjacentLog; next: AdjacentLog }; ticketsEnabled: boolean; /** Tracker to-dos finished/overdue on this day. */ dayTodos: { date: string; todos: DayTodo[] } }) {
  const [title, setTitle] = useState(shownTitle(workLog.title));
  const [savedTitle, setSavedTitle] = useState(workLog.title);
  const [meetingsDone, setMeetingsDone] = useState(workLog.meetings.every((meeting) => meeting.notes.trim()));
  const [meetingsWritten, setMeetingsWritten] = useState(workLog.meetings.filter((meeting) => meeting.notes.trim()).length);
  const [learningWritten, setLearningWritten] = useState(workLog.learningNotes.trim().length > 0);
  const [attachmentCount, setAttachmentCount] = useState(workLog.attachments.length);
  const [tickets, setTickets] = useState(workLog.tickets);
  const [dayType, setDayType] = useState<DayType>(workLog.dayType);
  const [renaming, startRename] = useTransition();
  const titleRef = useRef<HTMLInputElement>(null);
  const skipBeaconRef = useRef(false);
  useAiRefreshOnLeave(workLog.id, skipBeaconRef);

  function saveTitle() {
    // An empty field stores the day type's default, which stays hidden here.
    const next = title.trim() || DEFAULT_TITLE[dayType];
    if (next === savedTitle || (!title.trim() && DEFAULT_TITLES.has(savedTitle))) { setTitle(shownTitle(savedTitle)); return; }
    startRename(async () => {
      const result = await updateWorkLog({ workLogId: workLog.id, title: next });
      if (!result.ok) { setTitle(shownTitle(savedTitle)); toast.error(result.error.message); return; }
      setTitle(shownTitle(result.data.title));
      setSavedTitle(result.data.title);
      toast.success(title.trim() ? "Work log renamed" : "Title cleared");
    });
  }

  function changeDayType(next: DayType) {
    if (next === dayType) return;
    const previous = dayType;
    setDayType(next);
    startRename(async () => {
      const result = await updateWorkLog({ workLogId: workLog.id, dayType: next });
      if (!result.ok) { setDayType(previous); toast.error(result.error.message); return; }
      toast.success(next === "Work" ? "Back to a work day" : `Marked as ${DAY_LABEL[next].toLowerCase()}`);
    });
  }

  async function attach(input: { ticketKey: string; title?: string; projectName?: string; status?: WorkflowStatus; description?: string }) {
    const result = await upsertTicketForWorkLog({ workLogId: workLog.id, ticketKey: input.ticketKey, title: input.title, projectName: input.projectName, status: input.status });
    if (!result.ok) { toast.error(result.error.message); return false; }
    let nextTicket = toEditorTicket({ ...result.data.ticket, currentUpdate: result.data.currentUpdate, updates: result.data.ticket.updates });

    // Save the work text BEFORE the card mounts: TicketWorkCard seeds its
    // editor from `ticket.draft` once, so a card added empty and filled in
    // afterwards would never show what was just typed.
    const description = input.description?.trim() ?? "";
    // `status` only seeds a NEW ticket server-side; for an existing ticket the
    // chosen status is applied through this log's work update.
    const status = input.status ?? nextTicket.draft.status;
    if (description || status !== nextTicket.draft.status) {
      const saved = await saveTicketWorkUpdate({ workLogId: workLog.id, ticketId: nextTicket.id, description, status });
      if (saved.ok) nextTicket = { ...nextTicket, draft: { description, status }, status: saved.data.ticket.status, updatedAt: new Date() };
      else toast.error(saved.error.message);
    }

    // upsert only sets the project on a NEW ticket; apply an edit to an existing one here.
    const project = input.projectName?.trim() ?? "";
    if (input.projectName !== undefined && project !== (nextTicket.projectName ?? "")) {
      const updated = await updateTicket({ ticketId: nextTicket.id, projectName: project });
      if (updated.ok) nextTicket = { ...nextTicket, projectName: updated.data.projectName };
      else toast.error(updated.error.message);
    }

    const added = nextTicket;
    setTickets((current) => current.some((ticket) => ticket.id === added.id) ? current.map((ticket) => ticket.id === added.id ? added : ticket) : [...current, added]);
    toast.success(`${added.ticketKey} added to this log`);
    // After React paints the new card, put the cursor in its update line.
    setTimeout(() => focusTicket(added.ticketKey), 50);
    return true;
  }

  async function saveWork(input: { ticketId: string; draft: { description: string; status: WorkflowStatus } }): Promise<SaveResult> {
    const result = await saveTicketWorkUpdate({ workLogId: workLog.id, ticketId: input.ticketId, description: input.draft.description, status: input.draft.status });
    if (!result.ok) return { ok: false, message: result.error.message };
    setTickets((current) => current.map((ticket) => ticket.id === input.ticketId ? { ...ticket, status: result.data.ticket.status, draft: input.draft, updatedAt: new Date() } : ticket));
    return { ok: true };
  }

  /** Project lives on the Ticket, so this updates it everywhere, not just in this log. */
  async function saveProject(ticketId: string, projectName: string) {
    const result = await updateTicket({ ticketId, projectName });
    if (!result.ok) { toast.error(result.error.message); return undefined; }
    const stored = result.data.projectName;
    setTickets((current) => current.map((ticket) => ticket.id === ticketId ? { ...ticket, projectName: stored } : ticket));
    toast.success(stored ? "Project saved" : "Project cleared");
    return stored;
  }

  async function detach(ticketId: string) {
    const result = await detachTicketFromWorkLog({ workLogId: workLog.id, ticketId });
    if (!result.ok) { toast.error(result.error.message); return false; }
    setTickets((current) => current.filter((ticket) => ticket.id !== ticketId));
    toast.success("Ticket removed from this log");
    return true;
  }

  /** Scroll to a ticket's card and put the cursor in its update line. */
  function focusTicket(ticketKey: string) {
    const card = document.getElementById(`ticket-card-${ticketKey}`);
    card?.scrollIntoView({ behavior: "smooth", block: "center" });
    (card?.querySelector("[contenteditable='true']") as HTMLElement | null)?.focus();
  }

  const onMeetingsProgress = useCallback((done: boolean, written: number) => { setMeetingsDone(done); setMeetingsWritten(written); }, []);

  function updateHistory(ticketId: string, history: HistoryEntry[]) {
    setTickets((current) => current.map((ticket) => ticket.id === ticketId ? { ...ticket, history } : ticket));
  }

  // The numbered steps (Tickets drops out when tickets are off in Profile).
  const ticketsWritten = tickets.some((ticket) => ticket.draft.description.trim());
  const steps = [
    { id: "meetings-heading", label: "Meetings", done: meetingsDone },
    ...(ticketsEnabled ? [{ id: "tickets-heading", label: "Tickets", done: ticketsWritten }] : []),
    { id: "learning-heading", label: "Anything else", done: learningWritten },
  ];
  const anything = meetingsWritten > 0 || ticketsWritten || learningWritten || attachmentCount > 0;
  const day = <time dateTime={format(workLog.date, "yyyy-MM-dd")}>{format(workLog.date, "EEEE d MMMM")}</time>;
  const work = dayType === "Work";

  return (
    <SaveStatusProvider>
      {/* Graphite and ice (2026-12-11): the numbered steps on one white sheet, beside a
          dark "Your day" panel (what's done, Finish day), files and to-dos. */}
      <div className="lg lg-edit">
        <nav aria-label="Other work logs" className="lg-nav">
          <Link href={`/work-logs?day=${dayTodos.date}`} className="lg-link"><ArrowLeft className="size-4" aria-hidden="true" />Work Logs</Link>
          <span>
            <AdjacentLink log={adjacent.previous} direction="previous" />
            <AdjacentLink log={adjacent.next} direction="next" />
          </span>
        </nav>

        <header className="lg-top">
          <div className="min-w-0 flex-1">
            <p>{relative}</p>
            <h1>{day}</h1>
            <label htmlFor="work-log-title" className="sr-only">Log title (optional)</label>
            <input
              id="work-log-title"
              ref={titleRef}
              value={title}
              placeholder={work ? "Title (optional, written for you if empty)" : "Add a note (optional)"}
              disabled={renaming}
              onChange={(event) => setTitle(event.target.value)}
              onBlur={saveTitle}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); titleRef.current?.blur(); } }}
              className="lg-title"
            />
          </div>
          <div className="lg-actions">
            <span id="work-log-day-type-label" className="sr-only">Day type</span>
            <DayTypeToggle name="work-log-day-type" labelledBy="work-log-day-type-label" value={dayType} onChange={changeDayType} disabled={renaming} />
            {work ? <PasteNotesButton date={dayTodos.date} /> : null}
            <Link href={`/work-logs/${workLog.id}`} className="lg-btn"><Eye aria-hidden="true" />View log</Link>
          </div>
        </header>

        {!work ? (
          <section aria-label="Day off" className="lg-panel lg-off">
            <h2>This day is marked as {DAY_LABEL[dayType].toLowerCase()}.</h2>
            <p>Nothing to log on a day off. If you did work, switch back. Anything already written is kept.</p>
            <Button onClick={() => changeDayType("Work")} loading={renaming}>I worked that day</Button>
          </section>
        ) : null}

        {/* Hidden, not removed, on a day off: what's typed stays. */}
        <div className="lg-cols" hidden={!work}>
          <article className="lg-panel lg-steps">
            <MeetingSection workLogId={workLog.id} dateKey={dayTodos.date} meetings={workLog.meetings} step={1} onProgressChange={onMeetingsProgress} />

            {ticketsEnabled ? (
              <section aria-labelledby="tickets-heading">
                <StepHeading id="tickets-heading" step={2} done={ticketsWritten} title="Tickets you worked on" hint="Add the tickets you touched, then write a line for each." />
                <div className="flex flex-col gap-3">
                  {tickets.map((ticket) => <TicketWorkCard key={ticket.id} workLogId={workLog.id} ticket={ticket} onSaveWork={saveWork} onDetach={detach} onHistoryLoaded={updateHistory} onSaveProject={saveProject} />)}
                  <TicketSearch attachedKeys={tickets.map((ticket) => ticket.ticketKey)} onAttach={attach} onFocusAttached={(ticketKey) => focusTicket(ticketKey)} />
                </div>
              </section>
            ) : null}

            <LearningSection workLogId={workLog.id} initialNotes={workLog.learningNotes} step={ticketsEnabled ? 3 : 2} onFilledChange={setLearningWritten} />
          </article>

          <div className="lg-side">
            <AttachmentsSection workLogId={workLog.id} initial={workLog.attachments} onCountChange={setAttachmentCount} />
            <YourDay workLogId={workLog.id} steps={steps} canFinish={anything} skipBeaconRef={skipBeaconRef} />
            <DayTodos date={dayTodos.date} todos={dayTodos.todos} />
          </div>
        </div>
      </div>
    </SaveStatusProvider>
  );
}

/**
 * What's written so far, the save state and Finish day. Finishing waits for every
 * autosave to land, then opens the view page, which refreshes the AI summary and
 * offers Copy. Nothing is stored as "finished": a log with content already counts
 * as logged on the sprint strip.
 */
function YourDay({ workLogId, steps, canFinish, skipBeaconRef }: { workLogId: string; steps: Array<{ id: string; label: string; done: boolean }>; canFinish: boolean; skipBeaconRef: React.RefObject<boolean> }) {
  const router = useRouter();
  const { pendingCount, savingCount, error } = useSaveState();
  const [finishing, setFinishing] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!finishing) return;
    // A failed save keeps you here; the message below says why.
    if (error || pendingCount > 0 || savingCount > 0) return;
    skipBeaconRef.current = true;
    toast.success("Day logged");
    router.push(`/work-logs/${workLogId}?finished=1`);
  }, [finishing, pendingCount, savingCount, error, router, workLogId, skipBeaconRef]);

  const shown = finishing && error ? `Couldn't save: ${error}` : canFinish ? "" : message;

  return (
    <section aria-labelledby="your-day-heading" className="lg-panel lg-ai lg-finish">
      <div className="lg-head">
        <h2 id="your-day-heading">Your day</h2>
        <p>{steps.filter((step) => step.done).length} of {steps.length} written</p>
      </div>
      <ol>
        {steps.map((step) => (
          <li key={step.id}>
            <a href={`#${step.id}`} data-done={step.done || undefined}>
              <span aria-hidden="true">{step.done ? <Check strokeWidth={3} /> : null}</span>
              {step.label}
              {step.done ? <span className="sr-only">, written</span> : null}
            </a>
          </li>
        ))}
      </ol>
      <SaveStatusIndicator />
      {shown ? <p role="alert" className="lg-alert">{shown}</p> : null}
      <Button
        size="lg"
        loading={finishing && !error}
        onClick={() => {
          if (!canFinish) { setMessage("Write at least one line first: a meeting, a ticket or anything else."); return; }
          setMessage("");
          // Clicking blurs the field being typed in, which flushes its save.
          setFinishing(true);
        }}
      >
        Finish day
        <Check aria-hidden="true" />
      </Button>
    </section>
  );
}

/** Opens Quick log on this day (2026-11-20): rough notes in, Review, Apply appends here. */
function PasteNotesButton({ date }: { date: string }) {
  const { open } = useQuickLog();
  return (
    <button type="button" onClick={() => open({ kind: "worklog", date })} className="lg-btn">
      <ClipboardPaste aria-hidden="true" />Paste notes
    </button>
  );
}
