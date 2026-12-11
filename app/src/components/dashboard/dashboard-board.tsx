"use client";

import { ArrowRight, GitPullRequest, MessageCircle, NotebookPen } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { format, parseISO } from "date-fns";

import { cn } from "@/components/cn";
import { greeting } from "@/components/tracker/add-todo";
import { DoneCircle, type TrackerEntry, ago, byDue, byNeed, followStateOf, meetingOf, needsYou, plural, splitSticky, subscribeNever, todayIso } from "@/components/tracker/kit";
import { statusLine } from "@/components/tracker/rows";
import { TICKET_STATUS_LABELS, TICKET_STATUS_ORDER } from "@/components/ui/ticket-status-badge";
import type { NextStep } from "@/lib/contribution-steps";
import type { WorkflowStatus } from "@/lib/workflow-status";

export type DashboardData = {
  name: string | null;
  serverToday: string;
  sprint: { day: number; total: number };
  /** Open and not archived, each with its newest update only. */
  entries: TrackerEntry[];
  /** Today's work log, if there is one. */
  log: { dayOff: boolean; tickets: string[]; meetings: string[]; other: boolean } | null;
  /** Working days of this sprint, before today, without a log. */
  missing: string[];
  /** Open tickets, latest update first; null when tickets are switched off. */
  tickets: Array<{ id: string; key: string; title: string; status: WorkflowStatus; age: { quiet: boolean; label: string }; day: string | null }> | null;
  /** Not merged or closed, whoever needs you first. */
  contributions: Array<{ id: string; title: string; module: string; next: NextStep }>;
  notes: Array<{ id: string; title: string; updatedAt: string; pages: number }>;
};

const NEEDS_SHOWN = 7;
const ROWS = 4;
const openIn = (entry: TrackerEntry) => `/tracker?open=${entry.id}`;
const titleOf = (entry: TrackerEntry) => (entry.personal ? splitSticky(entry.subject).title || entry.subject : entry.subject);

/** One thing that needs you, whichever section it lives in. */
type Need = { id: string; mark: React.ReactNode; title: string; href: string; about: string; late?: boolean; action: string };

export function DashboardBoard({ data }: { data: DashboardData }) {
  const { entries, log, missing, tickets, contributions, notes } = data;
  const today = useSyncExternalStore(subscribeNever, todayIso, () => data.serverToday);
  const [all, setAll] = useState(false);

  const todos = entries.filter((entry) => entry.kind === "Task");
  const follows = entries.filter((entry) => entry.kind === "FollowUp");
  const due = todos.filter((entry) => needsYou(entry, today)).sort(byDue);
  const late = due.filter((entry) => entry.dueDate! < today).length;
  const pings = follows.filter((entry) => needsYou(entry, today)).sort(byNeed);
  const replies = pings.filter((entry) => followStateOf(entry) === "replied").length;
  // Dated first, then work to-dos without a date, as on the Tracker.
  const coming = [...todos.filter((entry) => !entry.personal), ...follows.filter((entry) => entry.dueDate)].filter((entry) => !needsYou(entry, today)).sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  const personal = todos.filter((entry) => entry.personal && !needsYou(entry, today)).sort(byDue);
  const minutes = entries.filter((entry) => entry.kind === "Note").sort((a, b) => meetingOf(b).day.localeCompare(meetingOf(a).day));
  const yours = contributions.filter((row) => row.next.group !== "wait");
  const quiet = tickets?.filter((ticket) => ticket.age.quiet).length ?? 0;

  const needs: Need[] = [
    ...due.map((entry) => {
      const status = statusLine(entry, today);
      return { id: entry.id, mark: <DoneCircle entry={entry} />, title: titleOf(entry), href: openIn(entry), about: [entry.personal ? "Personal" : "To-do", status.text, entry.ticketKey].filter(Boolean).join(" · "), late: status.late, action: "Open" };
    }),
    ...pings.map((entry) => ({ id: entry.id, mark: <MessageCircle aria-hidden="true" />, title: entry.subject, href: openIn(entry), about: `Follow-up · ${statusLine(entry, today).text}`, action: followStateOf(entry) === "replied" ? "Reply" : "Ping" })),
    // Every fix has a next step; only an answer from somebody else is urgent enough to be here.
    ...yours.filter((row) => row.next.step === "replied").map((row) => ({ id: row.id, mark: <GitPullRequest aria-hidden="true" />, title: row.title, href: `/contributions/${row.id}`, about: `Contribution · ${row.next.label}`, action: "Open" })),
    ...missing.map((day) => ({ id: day, mark: <NotebookPen aria-hidden="true" />, title: `No log for ${format(parseISO(day), "EEEE d MMMM")}`, href: `/work-logs?day=${day}`, about: "Work log", action: "Write" })),
  ];
  const shown = all ? needs : needs.slice(0, NEEDS_SHOWN);

  return (
    <div className="tk-focus tkd db">
      <header className="db-band">
        <div className="db-hello">
          <div className="min-w-0">
            <h1><span className="sr-only">Dashboard: </span><span suppressHydrationWarning>{greeting()}</span>{data.name ? `, ${data.name}` : ""}</h1>
            <p suppressHydrationWarning>{format(parseISO(today), "EEEE d MMMM")}, sprint day {data.sprint.day} of {data.sprint.total}</p>
          </div>
          <TodayLog log={log} />
        </div>
        <ul className="db-figures" data-count={tickets ? 4 : 3}>
          <Figure href="/tracker" count={due.length} label={`${plural(due.length, "to-do")} due`} about={late ? `${late} late` : "None late"} />
          <Figure href="/tracker?view=followups" count={pings.length} label={`${plural(pings.length, "follow-up")} for you`} about={replies ? `${replies} ${plural(replies, "reply", "replies")}` : `${follows.length} open in all`} />
          {tickets ? <Figure href="/tickets" count={tickets.length} label={`open ${plural(tickets.length, "ticket")}`} about={quiet ? `${quiet} quiet for a while` : "All recently updated"} /> : null}
          <Figure href="/contributions" count={contributions.length} label={`open ${plural(contributions.length, "contribution")}`} about={`${yours.length} for you to move on`} />
        </ul>
      </header>

      <div className="db-main">
        <section aria-labelledby="db-needs">
          <h2 id="db-needs">Needs you</h2>
          {needs.length ? (
            <ol className="db-needs">
              {shown.map((need) => (
                <li key={need.id}>
                  <span className="db-mark">{need.mark}</span>
                  <div className="min-w-0">
                    <Link href={need.href} className="tkd-title tap-area">{need.title}</Link>
                    <p className={cn("tkd-status", need.late && "tkd-late")} suppressHydrationWarning>{need.about}</p>
                  </div>
                  <Link href={need.href} aria-label={`${need.action}: ${need.title}`} className="db-act">{need.action}</Link>
                </li>
              ))}
            </ol>
          ) : <p className="db-none">You&apos;re all caught up. Late to-dos, replies and missed logs show up here.</p>}
          {needs.length > NEEDS_SHOWN ? <button type="button" onClick={() => setAll(!all)} className="tkd-link">{all ? "Show fewer" : `Show ${needs.length - NEEDS_SHOWN} more`}</button> : null}
        </section>

        <WorkInHand tickets={tickets} contributions={contributions} />

        <div className="db-two">
          <List id="db-minutes" title="Latest minutes" href="/tracker?view=notes" all="See all minutes" empty="No minutes yet.">
            {minutes.slice(0, 3).map((entry) => {
              const { title, day, person } = meetingOf(entry);
              return <Line key={entry.id} href={openIn(entry)} title={title} about={person && !title.includes(person) ? `With ${person}` : undefined} side={format(parseISO(day), "d MMM")} />;
            })}
          </List>
          <List id="db-notes" title="Notebooks" href="/notes" all="See all notebooks" empty="No notebooks yet.">
            {notes.slice(0, 3).map((note) => <Line key={note.id} href={`/notes/${note.id}`} title={note.title} side={ago(note.updatedAt, today)} />)}
          </List>
        </div>
      </div>

      <aside aria-label="People and plans" className="db-rail">
        <WaitingOn entries={follows} today={today} />
        <List id="db-coming" title="Coming up" href="/tracker" all="See all to-dos" empty="Nothing scheduled.">
          {coming.slice(0, 5).map((entry) => <Line key={entry.id} href={openIn(entry)} title={titleOf(entry)} side={entry.dueDate ? format(parseISO(entry.dueDate), "EEE d MMM") : "No date"} />)}
        </List>
        <List id="db-personal" title="Personal" href="/tracker?view=personal" all="See all personal to-dos" empty="Nothing personal open.">
          {personal.slice(0, 4).map((entry) => <Line key={entry.id} href={openIn(entry)} title={titleOf(entry)} side={entry.dueDate ? format(parseISO(entry.dueDate), "EEE d MMM") : undefined} />)}
        </List>
      </aside>
    </div>
  );
}

function Figure({ href, count, label, about }: { href: string; count: number; label: string; about: string }) {
  return (
    <li>
      <Link href={href}>
        <b>{count}</b>
        <span><span>{label}</span><small>{about}</small></span>
      </Link>
    </li>
  );
}

/** A titled list straight on the page: a heading, its link, then rows under hairlines. */
function List({ id, title, href, all, empty, children }: { id: string; title: string; href: string; all: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section aria-labelledby={id}>
      <div className="db-head"><h2 id={id}>{title}</h2><Link href={href} aria-label={all} className="tkd-link">See all</Link></div>
      {children.length ? <ul className="db-list">{children}</ul> : <p className="db-none">{empty}</p>}
    </section>
  );
}

function Line({ href, title, about, side }: { href: string; title: string; about?: string; side?: string }) {
  return (
    <li>
      <Link href={href} className="db-line">
        <span className="min-w-0"><b>{title}</b>{about ? <small>{about}</small> : null}</span>
        {side ? <small suppressHydrationWarning>{side}</small> : null}
      </Link>
    </li>
  );
}

/** In the band: whether today is written down yet, and the way to it. */
function TodayLog({ log }: { log: DashboardData["log"] }) {
  const parts = log ? [...log.tickets, ...log.meetings, ...(log.other ? ["other work"] : [])] : [];
  const state = log?.dayOff ? "Today is a day off" : parts.length ? `Logged today: ${parts.slice(0, 3).join(", ")}${parts.length > 3 ? ` and ${parts.length - 3} more` : ""}` : "Today isn't logged yet";
  return (
    <div className="db-log">
      <p>{state}</p>
      <Link href="/work-logs">{parts.length || log?.dayOff ? "Open today's log" : "Write today's log"}<ArrowRight aria-hidden="true" /></Link>
    </div>
  );
}

type Stage = { key: string; label: string; items: Array<{ id: string; href: string; title: string; about: string; side: string }> };

const CONTRIBUTION_STAGES = [["replied", "Someone replied"], ["you", "Your turn"], ["wait", "Waiting for others"]] as const;

/** Tickets or contributions, laid out by the stage each has reached. Empty stages are left out. */
function WorkInHand({ tickets, contributions }: Pick<DashboardData, "tickets" | "contributions">) {
  const [picked, setPicked] = useState<"tickets" | "contributions">("tickets");
  const showing = tickets ? picked : "contributions";
  const stages: Stage[] = (showing === "tickets"
    ? TICKET_STATUS_ORDER.map((status) => ({
        key: status,
        label: TICKET_STATUS_LABELS[status],
        items: tickets!.filter((ticket) => ticket.status === status).map((ticket) => ({ id: ticket.id, href: "/tickets", title: ticket.title, about: ticket.key, side: ticket.age.label })),
      }))
    : CONTRIBUTION_STAGES.map(([key, label]) => ({
        key,
        label,
        items: contributions.filter((row) => row.next.group === key).map((row) => ({ id: row.id, href: `/contributions/${row.id}`, title: row.title, about: row.module, side: row.next.label })),
      }))
  ).filter((stage) => stage.items.length);
  return (
    <section aria-labelledby="db-work">
      <div className="db-head">
        <h2 id="db-work">Work in hand</h2>
        {tickets ? (
          <div role="group" aria-label="Show" className="db-switch">
            <button type="button" aria-pressed={showing === "tickets"} onClick={() => setPicked("tickets")}>Tickets</button>
            <button type="button" aria-pressed={showing === "contributions"} onClick={() => setPicked("contributions")}>Contributions</button>
          </div>
        ) : null}
      </div>
      {stages.length ? (
        <div className="db-stages">
          {stages.map((stage) => (
            <section key={stage.key} aria-label={`${stage.label}: ${stage.items.length}`} data-stage={stage.key}>
              <h3><b>{stage.items.length}</b>{stage.label}</h3>
              <ul className="db-list">
                {stage.items.slice(0, ROWS).map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} className="db-item">
                      <b>{item.title}</b>
                      <small suppressHydrationWarning><span>{item.about}</span><span>{item.side}</span></small>
                    </Link>
                  </li>
                ))}
              </ul>
              {stage.items.length > ROWS ? <Link href={`/${showing}`} className="tkd-link db-more">{stage.items.length - ROWS} more</Link> : null}
            </section>
          ))}
        </div>
      ) : <p className="db-none">{showing === "tickets" ? "No open tickets. They appear here once you log work on one." : "No open fixes. Add one on Contributions."}</p>}
    </section>
  );
}

/** Who owes you an answer, one line each; whoever is due a ping comes first. */
function WaitingOn({ entries, today }: { entries: TrackerEntry[]; today: string }) {
  const people = new Map<string, { threads: TrackerEntry[]; due: number }>();
  for (const entry of entries) {
    if (followStateOf(entry) !== "waiting") continue;
    const name = entry.person ?? "Someone";
    const person = people.get(name) ?? { threads: [], due: 0 };
    person.threads.push(entry);
    if (needsYou(entry, today)) person.due += 1;
    people.set(name, person);
  }
  const sorted = [...people].sort(([, a], [, b]) => b.due - a.due || b.threads.length - a.threads.length);
  return (
    <List id="db-waiting" title="You're waiting on" href="/tracker?view=followups" all="See all follow-ups" empty="Nobody owes you a reply.">
      {sorted.slice(0, 4).map(([name, { threads, due }]) => (
        <li key={name}>
          <Link href={threads.length === 1 ? openIn(threads[0]) : "/tracker?view=followups"} className="db-person">
            <span aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
            <span className="min-w-0"><b>{name}</b><small>{threads.length === 1 ? threads[0].subject : `${threads.length} threads`}{due ? ", time to ping" : ""}</small></span>
          </Link>
        </li>
      ))}
    </List>
  );
}
