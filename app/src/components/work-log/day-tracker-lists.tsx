import { ArrowRight, Check, MessageSquareReply, Star } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/components/cn";
import type { DayTracker } from "@/lib/day-tracker";

/** The Tracker as it stood on the open day: to-dos, follow-ups and notes, side by side. */
export function DayTrackerLists({ tracker }: { tracker: DayTracker }) {
  if (!tracker.todos.length && !tracker.followUps.length && !tracker.notes.length) return null;
  return (
    <section className="dw-tracker" aria-label="In your Tracker that day">
      {tracker.todos.length ? <Todos todos={tracker.todos} /> : null}
      {tracker.followUps.length ? <FollowUps followUps={tracker.followUps} /> : null}
      {tracker.notes.length ? <Notes notes={tracker.notes} /> : null}
    </section>
  );
}

function Group({ title, href, children }: { title: string; href: string; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h2 className="dw-h2 flex items-center">
        {title}
        <Link href={href} className="ml-auto inline-flex min-h-8 items-center gap-1 px-1 max-md:min-h-11 font-sans text-sm font-semibold tracking-normal text-accent-text hover:underline">
          Open<span className="sr-only"> {title.toLowerCase()} in the Tracker</span><ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </h2>
      {children}
    </section>
  );
}

const TODO_ORDER = { overdue: 0, due: 1, added: 2, done: 3 } as const;

/** What a to-do was on that day, under its title (overdue and due read as urgent). */
const TODO_META = {
  overdue: { label: "Overdue", className: "font-semibold text-danger" },
  due: { label: "Due that day", className: "font-semibold text-danger" },
  added: { label: "Created", className: "text-text-muted" },
  done: { label: "Done", className: "text-text-muted" },
} as const;

function Todos({ todos }: { todos: DayTracker["todos"] }) {
  const sorted = [...todos].sort((a, b) => TODO_ORDER[a.state] - TODO_ORDER[b.state]);
  return (
    <Group title="To-dos" href="/tracker">
      <ul className="divide-y divide-border">
        {sorted.map((todo) => {
          // Finished on a later day: keep what it was that day, but tick it and strike it through.
          const struck = todo.state === "done" || Boolean(todo.doneLater);
          const meta = TODO_META[todo.state];
          return (
            <li key={todo.id} className="flex gap-3 py-3">
              <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2", struck ? "border-primary bg-primary text-primary-fg" : "border-text-subtle")} aria-hidden="true">
                {struck ? <Check className="size-3" strokeWidth={3.5} /> : null}
              </span>
              <span className="min-w-0 flex-1 text-base leading-snug [overflow-wrap:anywhere]">
                {struck ? <span className="sr-only">Done: </span> : null}
                <span className={struck ? "text-text-muted line-through" : "text-text"}>{todo.subject}</span>
                <span className={cn("mt-0.5 block text-sm", struck ? TODO_META.done.className : meta.className)}>
                  {struck ? `Done${todo.doneOn ? ` ${todo.doneOn}` : ""}` : `${meta.label}${todo.state === "overdue" && todo.due ? `, due ${todo.due}` : ""}`}
                </span>
              </span>
              {/* The colour sits on the wrapper: icons here take the text colour (globals.css). */}
              {todo.pinned ? <span className="mt-1 shrink-0 text-primary"><Star className="size-4 fill-current" aria-label="Important" /></span> : null}
            </li>
          );
        })}
      </ul>
    </Group>
  );
}

function FollowUps({ followUps }: { followUps: DayTracker["followUps"] }) {
  return (
    <Group title="Follow-ups" href="/tracker?view=followups">
      <ul className="divide-y divide-border">
        {followUps.map((entry) => {
          const person = entry.person ?? "Someone";
          return (
            <li key={entry.id} className="min-w-0 py-3">
              <p className="text-base leading-snug text-text [overflow-wrap:anywhere]">
                {entry.ticketKey ? <span className="dw-key mr-2">{entry.ticketKey}</span> : null}
                {entry.subject}
              </p>
              <p className="mt-0.5 line-clamp-2 text-sm text-text-muted">
                {entry.done ? "Closed" : entry.fromThem ? <><MessageSquareReply className="mr-1 inline size-4 align-[-0.15em]" aria-hidden="true" />{person} replied</> : `Waiting on ${person}`}
                {entry.note ? `: “${entry.note}”` : ""}
              </p>
            </li>
          );
        })}
      </ul>
    </Group>
  );
}

function Notes({ notes }: { notes: DayTracker["notes"] }) {
  return (
    <Group title="Notes" href="/tracker?view=notes">
      <ul className="divide-y divide-border">
        {notes.map((note) => (
          <li key={note.id} className="min-w-0 py-3 [overflow-wrap:anywhere]">
            <p className="text-base leading-snug text-text">{note.subject}</p>
            {note.note ? <p className="mt-0.5 line-clamp-3 text-sm text-text-muted">{note.note}</p> : null}
            {note.tags.length ? <p className="mt-1 flex flex-wrap gap-x-2 text-sm text-accent-text">{note.tags.map((tag) => <span key={tag}>#{tag}</span>)}</p> : null}
          </li>
        ))}
      </ul>
    </Group>
  );
}
