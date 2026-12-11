"use client";

import { format, parseISO } from "date-fns";
import { Check, Circle, Star } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";

export type DayTodo = {
  id: string;
  subject: string;
  status: "Open" | "Done";
  pinned: boolean;
  /** "YYYY-MM-DD" or null. */
  dueDate: string | null;
  /** ISO timestamp or null. */
  completedAt: string | null;
};

/** The browser's local calendar day of a timestamp. */
function localDay(iso: string) {
  return format(new Date(iso), "yyyy-MM-dd");
}

function subscribeNever() {
  return () => {};
}

/**
 * The Tracker's to-dos as they stood on this log's day: what you finished that
 * day, and what was due by then but still not done at the end of it.
 *
 * "That day" is the user's local calendar day, which only the browser knows,
 * so the server sends a slightly wider window and the narrowing happens here,
 * after hydration (the server paints a neutral placeholder).
 */
export function DayTodos({ date, todos }: { date: string; todos: DayTodo[] }) {
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);

  const completed = hydrated ? todos.filter((todo) => todo.completedAt && localDay(todo.completedAt) === date) : [];
  const overdue = hydrated
    ? todos.filter(
        (todo) =>
          todo.dueDate !== null &&
          todo.dueDate <= date &&
          // Not finished by the end of that day.
          !(todo.completedAt && localDay(todo.completedAt) <= date),
      )
    : [];
  const total = completed.length + overdue.length;

  return (
    <section aria-labelledby="day-todos-heading" className="lg-panel">
      <div className="lg-head">
        <h2 id="day-todos-heading">To-dos</h2>
        <Link href="/tracker" className="lg-link">Open Tracker</Link>
      </div>
      {!hydrated ? <p className="lg-empty">Loading…</p> : total === 0 ? <p className="lg-empty">None finished or overdue on this day.</p> : (
        <>
          {overdue.length ? <TodoGroup title="Not done that day" items={overdue} kind="overdue" date={date} /> : null}
          {completed.length ? <TodoGroup title="Done that day" items={completed} kind="done" date={date} /> : null}
        </>
      )}
    </section>
  );
}

function TodoGroup({ title, items, kind, date }: { title: string; items: DayTodo[]; kind: "done" | "overdue"; date: string }) {
  return (
    <div className="lg-todos">
      <h3>{title}</h3>
      <ul>
        {items.map((todo) => (
          <li key={todo.id}>
            {kind === "done" ? <Check aria-hidden="true" /> : <Circle aria-hidden="true" />}
            <span className="min-w-0 flex-1">
              {/* Overdue that day but finished since: struck through, so the log doesn't read as still pending. */}
              <span data-done={kind === "done" || Boolean(todo.completedAt) || undefined}>{todo.subject}</span>
              {kind === "overdue" && todo.dueDate ? (
                <small data-late={!todo.completedAt || undefined}>
                  {todo.dueDate === date ? "Due this day" : `Due ${format(parseISO(todo.dueDate), "d MMM")}`}
                  {todo.completedAt ? `, done ${format(new Date(todo.completedAt), "d MMM")}` : ""}
                </small>
              ) : null}
            </span>
            {todo.pinned ? <Star className="fill-current" aria-label="Important" /> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
