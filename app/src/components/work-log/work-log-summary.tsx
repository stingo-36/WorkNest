"use client";

import { format } from "date-fns";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { generateWorkLogSummary } from "@/actions/worklog";
import { toast } from "@/components/ui/toast";
import type { DayTodo } from "@/components/work-log/day-todos";
import { MarkdownContent } from "@/components/work-log/markdown-editor";

/**
 * Detail-page summary card, AI only (OpenRouter). Generated once automatically —
 * the first time the log is viewed with something in it — then only on
 * "Update". If AI isn't set up or a request fails, nothing is generated: the
 * card says why instead.
 */
export function WorkLogSummary({
  workLogId,
  summary,
  model,
  generatedAt,
  updatedAt,
  hasContent,
  todoDate,
  todos,
  aiOn,
  refreshIfStale = false,
}: {
  workLogId: string;
  summary: string | null;
  model: string | null;
  generatedAt: string | null;
  updatedAt: string;
  hasContent: boolean;
  /** Candidate Tracker to-dos; narrowed to the browser's local day below. */
  todoDate: string;
  todos: DayTodo[];
  /** An OpenRouter key is available (Profile or server). */
  aiOn: boolean;
  /** Just came from Finish day: bring an out-of-date summary up to date once. */
  refreshIfStale?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  // Guards the one-time auto run against React's double-invoked effects in dev.
  const autoStarted = useRef(false);
  // Generating writes updatedAt back unchanged, so any later edit makes this true.
  // A to-do ticked off after the summary was written also makes it stale (it may still say "overdue").
  const stale = Boolean(
    summary &&
      generatedAt &&
      (new Date(updatedAt) > new Date(generatedAt) || todos.some((todo) => todo.completedAt && new Date(todo.completedAt) > new Date(generatedAt))),
  );
  const hasTodoContent = todos.some((todo) => {
    const completedDay = todo.completedAt ? format(new Date(todo.completedAt), "yyyy-MM-dd") : null;
    return completedDay === todoDate || (todo.dueDate !== null && todo.dueDate <= todoDate && !(completedDay && completedDay <= todoDate));
  });
  const canSummarise = hasContent || hasTodoContent;

  function generate(auto: boolean) {
    setError(undefined);
    startTransition(async () => {
      const result = await generateWorkLogSummary({ workLogId, auto, tzOffset: new Date().getTimezoneOffset() });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      if (!auto) toast.success(summary ? "Summary updated" : "Summary generated");
      router.refresh();
    });
  }

  useEffect(() => {
    if ((summary && !(refreshIfStale && stale)) || !canSummarise || !aiOn || autoStarted.current) return;
    autoStarted.current = true;
    generate(true);
    // Runs once per mount; `generate` is recreated every render on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary, canSummarise, aiOn, refreshIfStale, stale]);

  return (
    <section aria-labelledby="summary-heading" aria-busy={pending} className="lg-panel lg-ai">
      <div className="lg-head">
        <h2 id="summary-heading">AI summary</h2>
        {aiOn ? (
          <button type="button" onClick={() => generate(false)} disabled={pending || !canSummarise}>
            <RefreshCw className={pending ? "motion-safe:animate-spin" : undefined} aria-hidden="true" />
            {pending ? "Writing…" : summary ? "Update" : "Write summary"}
          </button>
        ) : null}
      </div>
      <div aria-live="polite">
        {error ? (
          <p role="alert" className="lg-alert">
            {error}
            {/Profile/.test(error) ? <> <Link href="/profile?section=ai">Open AI settings</Link></> : null}
          </p>
        ) : null}
        {summary ? (
          <>
            <MarkdownContent value={summary} />
            {stale ? <p className="lg-alert">The log or its to-dos changed after this was written.</p> : null}
            <small>
              {model}
              {generatedAt ? <>, <time dateTime={generatedAt} suppressHydrationWarning>{format(new Date(generatedAt), "d MMM yyyy, h:mm a")}</time></> : null}
            </small>
          </>
        ) : pending ? <p>Writing a summary of this day…</p> : !aiOn ? (
          <p>AI isn’t set up, so no summary is written. Add your OpenRouter key in <Link href="/profile?section=ai">Profile, AI</Link>.</p>
        ) : !error ? <p>{canSummarise ? "No summary yet." : "Nothing to summarise yet. Add tickets, meeting notes, work done or to-dos first."}</p> : null}
      </div>
    </section>
  );
}
