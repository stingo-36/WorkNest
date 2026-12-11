import { format } from "date-fns";
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, FileText, Link2, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { listTodosForDay } from "@/actions/follow-ups";
import { getAdjacentWorkLogs, getWorkLog } from "@/actions/worklog";
import { TICKET_STATUS_LABELS } from "@/components/ui/ticket-status-badge";
import { attachmentHref, formatBytes } from "@/components/work-log/attachment-utils";
import { CopyLogButton } from "@/components/work-log/copy-log-button";
import { DayTodos } from "@/components/work-log/day-todos";
import { DAY_LABEL, DEFAULT_TITLE } from "@/components/work-log/day-type";
import { MarkdownContent } from "@/components/work-log/markdown-editor";
import type { HistoryEntry } from "@/components/work-log/types";
import { WorkLogSummary } from "@/components/work-log/work-log-summary";
import { getAiSettings } from "@/lib/ai-settings";
import { requireUser } from "@/lib/session";
import { getTicketsWithHistory } from "@/lib/tickets";
import { getUserSettings } from "@/lib/user-settings";
import type { WorkflowStatus } from "@/lib/workflow-status";

import "./log.css";

export const metadata = { title: "Work Log" };

const AUTO_TITLES = new Set<string>(Object.values(DEFAULT_TITLE));

export default async function WorkLogViewPage({ params, searchParams }: { params: Promise<{ workLogId: string }>; searchParams: Promise<{ finished?: string }> }) {
  const { workLogId } = await params;
  const finished = (await searchParams).finished === "1";
  const [result, adjacentResult, user] = await Promise.all([getWorkLog(workLogId), getAdjacentWorkLogs(workLogId), requireUser()]);
  if (!result.ok) notFound();
  const data = result.data;
  const [{ ticketsEnabled }, ai] = await Promise.all([getUserSettings(user.id), getAiSettings(user.id)]);

  // Full history per ticket (work-log updates + direct ticket updates), newest first.
  const timelines = await getTicketsWithHistory(user.id, data.ticketUpdates.map((update) => update.ticket.id));
  const histories = data.ticketUpdates.map((update): HistoryEntry[] => {
    const ticket = timelines.get(update.ticket.id);
    if (!ticket) return [];
    return [
      ...ticket.updates.map((entry) => ({ id: entry.id, description: entry.description, status: entry.status, createdAt: new Date(entry.createdAt), updatedAt: new Date(entry.updatedAt), workLog: entry.workLog ? { id: entry.workLog.id, title: entry.workLog.title, date: new Date(entry.workLog.date) } : null })),
      ...ticket.historyEntries.map((entry) => ({ id: entry.id, description: entry.body, status: entry.status, createdAt: new Date(entry.createdAt), updatedAt: new Date(entry.createdAt), workLog: null })),
    ].sort((a, b) => (b.workLog?.date ?? b.createdAt).getTime() - (a.workLog?.date ?? a.createdAt).getTime() || b.createdAt.getTime() - a.createdAt.getTime());
  });

  const date = new Date(data.date);
  // WorkLog.date is UTC midnight, so its ISO prefix is the calendar day.
  const dayIso = date.toISOString().slice(0, 10);
  const todosResult = await listTodosForDay({ date: dayIso });
  const dayTodos = todosResult.ok
    ? todosResult.data.map((todo) => ({
        ...todo,
        dueDate: todo.dueDate ? todo.dueDate.toISOString().slice(0, 10) : null,
        completedAt: todo.completedAt?.toISOString() ?? null,
      }))
    : [];
  const createdAt = new Date(data.createdAt);
  const updatedAt = new Date(data.updatedAt);
  const customTitle = AUTO_TITLES.has(data.title) ? null : data.title;
  const isWork = data.dayType === "Work";

  const tickets = data.ticketUpdates.map((update, index) => ({
    id: update.ticket.id,
    ticketKey: update.ticket.ticketId,
    title: update.ticket.title,
    projectName: update.ticket.projectName,
    status: update.ticket.status,
    updatedAt: new Date(update.ticket.updatedAt),
    draft: { description: update.description, status: update.status },
    history: histories[index],
  }));
  const meetings = [...data.meetings].sort((a, b) => a.order - b.order);
  const meetingsNoted = meetings.filter((meeting) => meeting.notes.trim()).length;
  const learning = data.learningNotes.trim();
  const attachments = data.attachments;

  const adjacent = adjacentResult.ok ? adjacentResult.data : { previous: null, next: null };
  const displayName = user.name ?? user.email ?? "You";

  // Plain-text version for "Copy as text".
  const copyText = [
    `${format(date, "EEEE, d MMMM yyyy")}${customTitle ? ` — ${customTitle}` : ""}`,
    isWork ? "" : `Day type: ${DAY_LABEL[data.dayType]}`,
    ticketsEnabled && tickets.length ? `\nTickets\n${tickets.map((ticket) => `- ${ticket.ticketKey} ${ticket.title}${ticket.projectName ? ` (${ticket.projectName})` : ""} [${TICKET_STATUS_LABELS[ticket.draft.status]}]${ticket.draft.description.trim() ? `\n  ${ticket.draft.description.trim().replace(/\n/g, "\n  ")}` : ""}`).join("\n")}` : "",
    meetingsNoted ? `\nMeetings\n${meetings.filter((meeting) => meeting.notes.trim()).map((meeting) => `${meeting.name}\n${meeting.notes.trim()}`).join("\n\n")}` : "",
    learning ? `\nWork done\n${learning}` : "",
    attachments.length ? `\nLinks & files\n${attachments.map((item) => `- ${item.name}${item.kind === "Link" && item.url ? `: ${item.url}` : ""}`).join("\n")}` : "",
  ].filter(Boolean).join("\n");

  const todosDone = dayTodos.filter((todo) => todo.completedAt?.slice(0, 10) === dayIso).length;
  const day = format(date, "EEEE d MMMM");
  const counts = [
    ticketsEnabled ? `${tickets.length} ${tickets.length === 1 ? "ticket" : "tickets"}` : "",
    `${meetingsNoted} ${meetingsNoted === 1 ? "meeting" : "meetings"}`,
    `${todosDone} ${todosDone === 1 ? "to-do" : "to-dos"} done`,
  ].filter(Boolean).join(", ");
  // A meeting nobody wrote about is one name on a line, not a row of its own.
  const told = meetings.filter((meeting) => meeting.notes.trim() || meeting.minutes.length);
  const untold = meetings.filter((meeting) => !told.includes(meeting));

  return (
    // Graphite and ice (2026-12-11): the day as one white sheet (tickets with their
    // own history, meetings, work done) beside the dark AI summary, to-dos and files.
    <div className="lg">
      <nav aria-label="Work log navigation" className="lg-nav">
        <Link href={`/work-logs?day=${dayIso}`} className="lg-link"><ArrowLeft className="size-4" aria-hidden="true" />Work Logs</Link>
        <span>
          <AdjacentLink log={adjacent.previous} direction="previous" />
          <AdjacentLink log={adjacent.next} direction="next" />
        </span>
      </nav>

      <header className="lg-top">
        <div className="min-w-0">
          <p>{DAY_LABEL[data.dayType]}, <time dateTime={dayIso}>{format(date, customTitle ? "EEEE d MMMM yyyy" : "yyyy")}</time></p>
          <h1 className="text-balance">{customTitle ?? day}</h1>
          {isWork ? <p>{counts}</p> : null}
        </div>
        <div className="lg-actions">
          <CopyLogButton text={copyText} />
          <Link href={`/work-logs/${data.id}/edit`} className="lg-btn" data-tone="dark"><Pencil aria-hidden="true" />Edit log</Link>
        </div>
      </header>

      <div className="lg-cols">
        <article className="lg-panel lg-sheet">
          {!isWork ? (
            <section className="lg-off">
              <h2>This day was marked as {data.dayType === "Holiday" ? "a holiday" : "leave"}.</h2>
              <p>No meetings or ticket work were logged. If that’s wrong, change the day type from Edit log.</p>
            </section>
          ) : (
            <>
              {ticketsEnabled ? (
                <section aria-labelledby="tickets-heading">
                  <h2 id="tickets-heading">Tickets</h2>
                  {tickets.length ? <ol>{tickets.map((ticket) => <Ticket key={ticket.id} ticket={ticket} workLogId={data.id} />)}</ol> : <p className="lg-empty">No tickets in this log.</p>}
                </section>
              ) : null}

              <section aria-labelledby="meetings-heading">
                <h2 id="meetings-heading">Meetings</h2>
                {told.length ? (
                  <ol>
                    {told.map((meeting) => (
                      <li key={meeting.id} className="lg-item">
                        <h3>{meeting.name}</h3>
                        {meeting.notes.trim() ? <MarkdownContent value={meeting.notes} /> : null}
                        {meeting.minutes.length ? (
                          <ul aria-label={`${meeting.name} minutes`} className="lg-minutes">
                            {meeting.minutes.map(({ followUp }) => (
                              <li key={followUp.id}><Link href={`/tracker?open=${followUp.id}`} className="lg-link"><FileText className="size-4 shrink-0" aria-hidden="true" /><span className="truncate">{followUp.subject}</span></Link></li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                ) : null}
                {untold.length ? <p className="lg-empty">No notes for {untold.map((meeting) => meeting.name).join(", ")}.</p> : null}
                {meetings.length === 0 ? <p className="lg-empty">No meetings on this day.</p> : null}
              </section>

              <section aria-labelledby="work-done-heading">
                <h2 id="work-done-heading">Work done</h2>
                {learning ? <MarkdownContent value={data.learningNotes} className="pb-4" /> : <p className="lg-empty">Nothing added for this day.</p>}
              </section>
            </>
          )}
        </article>

        <aside aria-label="Log details" className="lg-side">
          <WorkLogSummary
            workLogId={data.id}
            refreshIfStale={finished}
            // Summaries without a model were built by code before AI-only (2026-10-02); not shown.
            summary={data.summaryModel ? data.summary : null}
            model={data.summaryModel}
            generatedAt={data.summaryModel && data.summaryGeneratedAt ? new Date(data.summaryGeneratedAt).toISOString() : null}
            updatedAt={updatedAt.toISOString()}
            hasContent={isWork && Boolean(learning || meetingsNoted || (ticketsEnabled && tickets.length))}
            todoDate={dayIso}
            todos={dayTodos}
            aiOn={ai.aiOn}
          />
          <DayTodos date={dayIso} todos={dayTodos} />
          <section aria-labelledby="attachments-heading" className="lg-panel">
            <h2 id="attachments-heading">Files and links</h2>
            {attachments.length === 0 ? <p className="lg-empty">None on this day.</p> : (
              <ul className="lg-files">
                {attachments.map((item) => (
                  <li key={item.id}>
                    <a href={attachmentHref(item)} target="_blank" rel="noopener noreferrer">
                      {item.kind === "Link" ? <Link2 aria-hidden="true" /> : <FileText aria-hidden="true" />}
                      <span className="min-w-0 flex-1 truncate">{item.name}</span>
                      {item.kind === "Link" ? <ExternalLink aria-hidden="true" /> : <small>{formatBytes(item.size)}</small>}
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="lg-made">
            Created by {displayName} on <time dateTime={createdAt.toISOString()}>{format(createdAt, "d MMM, HH:mm")}</time>. Edited <time dateTime={updatedAt.toISOString()}>{format(updatedAt, "d MMM, HH:mm")}</time>.
          </p>
        </aside>
      </div>
    </div>
  );
}

type ViewTicket = { id: string; ticketKey: string; title: string; projectName: string | null; draft: { description: string; status: WorkflowStatus }; history: HistoryEntry[] };

/** How many of a ticket's other updates show before the rest fold away. */
const HISTORY_PREVIEW = 2;

/** One ticket: what was done that day first, then its other updates, newest first. */
function Ticket({ ticket, workLogId }: { ticket: ViewTicket; workLogId: string }) {
  const others = ticket.history.filter((entry) => entry.workLog?.id !== workLogId);
  const folded = others.slice(HISTORY_PREVIEW);
  return (
    <li id={`ticket-card-${ticket.ticketKey}`} className="lg-item">
      <div className="lg-ticket">
        <span className="dw-key">{ticket.ticketKey}</span>
        <h3>{ticket.title}</h3>
        <span className="lg-status" data-status={ticket.draft.status}>{TICKET_STATUS_LABELS[ticket.draft.status]}</span>
      </div>
      {ticket.projectName ? <p className="lg-project">{ticket.projectName}</p> : null}
      {ticket.draft.description.trim() ? <MarkdownContent value={ticket.draft.description} className="lg-did" /> : <p className="lg-empty">No update written for this ticket.</p>}
      {others.length ? <History entries={others.slice(0, HISTORY_PREVIEW)} /> : null}
      {folded.length ? (
        <details className="lg-more">
          <summary className="lg-link">Show {folded.length} more {folded.length === 1 ? "update" : "updates"}<ChevronDown className="size-4" aria-hidden="true" /></summary>
          <History entries={folded} />
        </details>
      ) : null}
    </li>
  );
}

function History({ entries }: { entries: HistoryEntry[] }) {
  return (
    <ol className="lg-history" aria-label="Other updates on this ticket">
      {entries.map((entry) => {
        const at = entry.workLog?.date ?? entry.createdAt;
        return (
          <li key={entry.id}>
            <time dateTime={at.toISOString()}>{format(at, "d MMM")}</time>
            <div className="min-w-0">
              {entry.description.trim() ? <MarkdownContent value={entry.description} className="line-clamp-3" /> : null}
              <small>{TICKET_STATUS_LABELS[entry.status]}</small>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** ‹ / › to the neighbouring log's read-only view; dimmed when there is none. */
function AdjacentLink({ log, direction }: { log: { id: string; date: Date } | null; direction: "previous" | "next" }) {
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  if (!log) return <span className="lg-step" aria-hidden="true"><Icon /></span>;
  const label = format(new Date(log.date), "EEEE d MMMM");
  return (
    <Link href={`/work-logs/${log.id}`} aria-label={`${direction === "previous" ? "Previous" : "Next"} work log: ${label}`} title={label} className="lg-step" data-dir={direction}>
      <Icon aria-hidden="true" /><span>{format(new Date(log.date), "EEE d MMM")}</span>
    </Link>
  );
}
