"use client";

import { format } from "date-fns";
import { Plus, Search, Ticket as TicketIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent } from "react";

import { appendTicketHistoryEntry, deleteTicketHistoryEntry, updateTicket } from "@/actions/tickets";
import { NewTicketPanel, StatusGlyph, TicketPanel, type TicketItem } from "@/components/tickets/ticket-panel";
import { plain } from "@/components/work-log/day-summary";
import { EmptyState } from "@/components/ui/empty-state";
import { TICKET_STATUS_LABELS } from "@/components/ui/ticket-status-badge";
import { toast } from "@/components/ui/toast";
import { dayOf, newestFirst, stampDay, ticketAge } from "@/lib/ticket-days";
import type { WorkflowStatus } from "@/lib/workflow-status";

/** Done is the dark strip under the columns, not a column. */
const COLUMNS: WorkflowStatus[] = ["InProgress", "Blocked", "SentToQA", "ReadyForProduction", "Released"];
const DONE_SHOWN = 5;

const byNewest = (a: TicketItem, b: TicketItem) =>
  newestFirst(a.lastUpdate ?? { createdAt: a.createdAt, logDate: null }, b.lastUpdate ?? { createdAt: b.createdAt, logDate: null });
const lastDay = (ticket: TicketItem) => (ticket.lastUpdate ? stampDay(ticket.lastUpdate) : dayOf(ticket.createdAt));
/** Under 1280px the open ticket covers the board instead of sitting beside it. */
const coversBoard = () => window.matchMedia("(width < 80rem)").matches;

/**
 * Tickets as a board (2026-12-10): a column per status that has tickets, a slim
 * strip for each that hasn't, Done along the bottom, and the open ticket beside it.
 * Dragging a card changes its status; the pills in the panel do the same by keyboard.
 */
export function TicketBoard({ initialTickets, loadError, daysOff: daysOffList = [] }: { initialTickets: TicketItem[]; loadError?: string; daysOff?: string[] }) {
  const [tickets, setTickets] = useState(initialTickets);
  const daysOff = useMemo(() => new Set(daysOffList), [daysOffList]);
  // Start on the newest ticket in flight, so the panel is never an empty box.
  const [openId, setOpenId] = useState(() => [...initialTickets].sort(byNewest).find((ticket) => ticket.status === "InProgress")?.id ?? "");
  const [creating, setCreating] = useState(false);
  /** Set once the user opens something: the panel may then cover the board on small screens. */
  const [onTop, setOnTop] = useState(false);
  const [query, setQuery] = useState("");
  const [allDone, setAllDone] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [dragId, setDragId] = useState("");
  const [over, setOver] = useState<WorkflowStatus | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  // `?ticket=<id>` (links from Ask) opens that ticket.
  const linkedId = useSearchParams().get("ticket");
  const linked = linkedId && tickets.some((ticket) => ticket.id === linkedId) ? linkedId : null;
  const [handledLink, setHandledLink] = useState<string | null>(null);
  if (linked !== handledLink) {
    setHandledLink(linked);
    if (linked) {
      setQuery("");
      setCreating(false);
      setOpenId(linked);
      setOnTop(true);
    }
  }
  useEffect(() => {
    if (linkedId) window.history.replaceState(null, "", "/tickets");
  }, [linkedId]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const opened = tickets.find((ticket) => ticket.id === openId) ?? null;
  const needle = query.trim().toLocaleLowerCase();
  const found = useMemo(
    () => tickets
      .filter((ticket) => !needle || `${ticket.ticketId} ${ticket.title} ${ticket.projectName ?? ""}`.toLocaleLowerCase().includes(needle))
      .sort(byNewest),
    [tickets, needle],
  );
  const done = found.filter((ticket) => ticket.status === "Done");
  const doneShown = allDone || needle ? done : done.slice(0, DONE_SHOWN);
  const doneCount = tickets.filter((ticket) => ticket.status === "Done").length;

  function patch(id: string, change: Partial<TicketItem>) {
    setTickets((current) => current.map((ticket) => (ticket.id === id ? { ...ticket, ...change } : ticket)));
  }

  function open(id: string) {
    setCreating(false);
    setOpenId(id);
    setOnTop(true);
    if (coversBoard()) requestAnimationFrame(() => { panelRef.current?.scrollTo(0, 0); panelRef.current?.focus(); });
  }

  function close() {
    setOnTop(false);
    if (creating) setCreating(false);
    // Beside the board the panel goes away; over it, the board is simply uncovered.
    else if (!coversBoard()) setOpenId("");
    if (openId) document.getElementById(`ticket-${openId}`)?.focus();
  }

  /** One history entry plus the status it sets. A move with no text says so itself. */
  async function record(ticket: TicketItem, body: string, status: WorkflowStatus) {
    const result = await appendTicketHistoryEntry({
      ticketId: ticket.id,
      body: body || `Status changed from ${TICKET_STATUS_LABELS[ticket.status]} to ${TICKET_STATUS_LABELS[status]}.`,
      status,
    });
    if (!result.ok) {
      toast.error("Ticket update was not saved", { description: result.error.message });
      return null;
    }
    const { entry } = result.data;
    patch(ticket.id, { status: result.data.ticket.status, lastUpdate: { id: entry.id, body: entry.body, createdAt: entry.createdAt.toISOString(), logDate: null } });
    return entry.id;
  }

  async function drop(status: WorkflowStatus) {
    const ticket = tickets.find((item) => item.id === dragId);
    setDragId("");
    setOver(null);
    if (!ticket || ticket.status === status) return;
    patch(ticket.id, { status }); // at once; put back if saving fails
    const entryId = await record(ticket, "", status);
    if (!entryId) {
      patch(ticket.id, { status: ticket.status });
      return;
    }
    // A drop is easy to get wrong, and it writes history, so it can be taken back.
    toast.success(`${ticket.ticketId} moved to ${TICKET_STATUS_LABELS[status]}`, {
      action: { label: "Undo", onClick: () => void undoMove(ticket, entryId) },
    });
  }

  async function undoMove(before: TicketItem, entryId: string) {
    const restored = await updateTicket({ ticketId: before.id, status: before.status });
    const removed = restored.ok ? await deleteTicketHistoryEntry({ ticketId: before.id, entryId }) : restored;
    if (restored.ok) patch(before.id, { status: before.status, ...(removed.ok ? { lastUpdate: before.lastUpdate } : {}) });
    if (!removed.ok) toast.error("The move was not undone", { description: removed.error.message });
  }

  const dropZone = (status: WorkflowStatus) => ({
    "data-over": (dragId && over === status) || undefined,
    onDragOver: (event: DragEvent) => {
      if (!dragId) return;
      event.preventDefault();
      if (over !== status) setOver(status);
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      void drop(status);
    },
  });

  // Cards are links: they drag in every browser and can be opened in a new tab.
  const cardProps = (ticket: TicketItem) => ({
    id: `ticket-${ticket.id}`,
    href: `/tickets?ticket=${ticket.id}`,
    draggable: true,
    "aria-current": (!creating && ticket.id === openId) || undefined,
    onClick: (event: MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      open(ticket.id);
    },
    onDragStart: (event: DragEvent) => {
      event.dataTransfer.effectAllowed = "move";
      setDragId(ticket.id);
    },
    onDragEnd: () => { setDragId(""); setOver(null); },
  });

  return (
    <div className="tkb">
      <header className="tkb-head">
        <div className="min-w-0 flex-1">
          <h1 className="dw-title">Tickets</h1>
          <p className="text-text-muted">{tickets.length - doneCount} open, {doneCount} finished</p>
        </div>
        <label className="dw-search">
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <span className="sr-only">Search tickets</span>
          <input ref={searchRef} type="search" value={query} autoComplete="off" placeholder="Search number, title, project" onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") setQuery(""); }} />
        </label>
        <button type="button" onClick={() => { setCreating(true); setOnTop(true); }} className="dw-btn"><Plus className="size-4" aria-hidden="true" />New ticket</button>
      </header>

      {loadError ? <p role="alert" className="mt-5 font-medium text-danger">Tickets could not be loaded. {loadError}</p> : null}
      {needle && !found.length ? (
        <p role="status" className="dw-notice">No ticket matches “{query.trim()}”.<button type="button" onClick={() => setQuery("")} className="dw-link cursor-pointer">Clear search</button></p>
      ) : null}

      <div className="tkb-split">
        {tickets.length === 0 && !loadError ? (
          <div className="min-w-0 flex-1">
            <EmptyState icon={TicketIcon} title="No tickets yet" description="Create one here, or type its number in a work log." action={<button type="button" onClick={() => { setCreating(true); setOnTop(true); }} className="dw-btn">New ticket</button>} />
          </div>
        ) : (
          <div className="tkb-board">
            <div className="tkb-cols">
              {COLUMNS.map((status) => {
                const items = found.filter((ticket) => ticket.status === status);
                return (
                  <section key={status} aria-label={TICKET_STATUS_LABELS[status]} data-slim={!items.length || undefined} className="tkb-col" {...dropZone(status)}>
                    <h2><StatusGlyph status={status} /><span>{TICKET_STATUS_LABELS[status]}</span><span className="tkb-count">{items.length}</span></h2>
                    {items.length ? (
                      <ul>
                        {items.map((ticket) => {
                          const age = ticketAge(ticket.lastUpdate, ticket.createdAt, daysOff);
                          const last = ticket.lastUpdate ? plain(ticket.lastUpdate.body).trim() : "";
                          return (
                            <li key={ticket.id}>
                              <a {...cardProps(ticket)} className="tkb-card">
                                <span className="tkb-key">{ticket.ticketId}</span>
                                <b>{ticket.title}</b>
                                {last ? <span className="tkb-last">{last}</span> : null}
                                <span className={age.quiet ? "tkb-quiet" : "tkb-age"} suppressHydrationWarning>{age.label}</span>
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </section>
                );
              })}
            </div>

            <section aria-label="Done" className="tkb-done" {...dropZone("Done")}>
              <h2>Done <span>{done.length}</span></h2>
              {done.length ? (
                <ul>
                  {doneShown.map((ticket) => (
                    <li key={ticket.id}>
                      <a {...cardProps(ticket)}>
                        <span className="tkb-key">{ticket.ticketId}</span>
                        <span className="min-w-0 flex-1 truncate font-medium">{ticket.title}</span>
                        <time dateTime={format(lastDay(ticket), "yyyy-MM-dd")} suppressHydrationWarning>{format(lastDay(ticket), "d MMM")}</time>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
              {done.length > doneShown.length || (allDone && !needle && done.length > DONE_SHOWN) ? (
                <button type="button" aria-expanded={allDone} onClick={() => setAllDone(!allDone)} className="tkb-more">{allDone ? "Show fewer" : `Show all ${done.length}`}</button>
              ) : null}
            </section>
          </div>
        )}

        {creating || opened ? (
          <aside
            ref={panelRef}
            tabIndex={-1}
            aria-label={creating ? "New ticket" : `${opened?.ticketId} ${opened?.title}`}
            data-open={onTop || undefined}
            className="tkb-panel"
            onKeyDown={(event) => { if (event.key === "Escape" && !event.defaultPrevented && coversBoard() && !(event.target as Element).closest("dialog")) close(); }}
          >
            {creating ? (
              <NewTicketPanel
                onClose={close}
                onCreated={(ticket) => { setTickets((current) => [ticket, ...current]); setQuery(""); open(ticket.id); }}
              />
            ) : opened ? (
              <TicketPanel
                key={opened.id}
                ticket={opened}
                daysOff={daysOff}
                draft={drafts[opened.id] ?? ""}
                onDraft={(text) => setDrafts((current) => ({ ...current, [opened.id]: text }))}
                onRecord={async (body, status) => (await record(opened, body, status)) !== null}
                onChange={(change) => patch(opened.id, change)}
                onClose={close}
              />
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
