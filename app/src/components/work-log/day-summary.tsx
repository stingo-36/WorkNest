"use client";

import { format, isToday } from "date-fns";
import { CircleCheck, Clock, MessageCircle, RefreshCw, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { summaryParts, type SummaryTone } from "@/lib/summary-parts";

type Job = { busy: boolean; error: string | null };
type Run = { force: boolean };

/**
 * AI summaries for the Work Logs page. They go through the route handler, not a
 * server action: actions queue one behind another, so a slow AI reply would hold
 * up the next save. One request per log at a time; a save made meanwhile runs after it.
 */
export function useDaySummaries(aiOn: boolean) {
  const router = useRouter();
  const [jobs, setJobs] = useState<Record<string, Job>>({});
  const running = useRef(new Set<string>());
  const queued = useRef(new Map<string, Run>());

  async function update(workLogId: string, force = false) {
    if (!aiOn) return;
    if (running.current.has(workLogId)) {
      queued.current.set(workLogId, { force });
      return;
    }
    running.current.add(workLogId);
    setJobs((current) => ({ ...current, [workLogId]: { busy: true, error: null } }));
    let next: Run | undefined = { force };
    let error: string | null = null;
    while (next) {
      queued.current.delete(workLogId);
      error = await request(workLogId, next.force);
      next = queued.current.get(workLogId);
    }
    running.current.delete(workLogId);
    setJobs((current) => ({ ...current, [workLogId]: { busy: false, error } }));
    router.refresh();
  }

  // Left the page with a save still waiting its turn: the server finishes it in the background.
  useEffect(() => {
    const waiting = queued.current;
    function send() {
      const body = JSON.stringify({ tzOffset: new Date().getTimezoneOffset() });
      for (const id of waiting.keys()) navigator.sendBeacon(`/api/work-logs/${id}/ai-refresh`, new Blob([body], { type: "application/json" }));
      waiting.clear();
    }
    window.addEventListener("pagehide", send);
    return () => {
      window.removeEventListener("pagehide", send);
      send();
    };
  }, []);

  return { jobs, update };
}

/** Returns what to tell the user, or null when the summary is up to date. */
async function request(workLogId: string, force: boolean): Promise<string | null> {
  try {
    const response = await fetch(`/api/work-logs/${workLogId}/ai-refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tzOffset: new Date().getTimezoneOffset(), wait: true, force }),
      keepalive: true,
    });
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    return response.ok ? null : (body.error ?? "The summary couldn’t be written.");
  } catch {
    return "The summary couldn’t be written. Check your connection.";
  }
}

export function DaySummary({ summary, writtenAt, stale, aiOn, job, onUpdate }: { summary: string | null; writtenAt: string | null; stale: boolean; aiOn: boolean; job?: Job; onUpdate: () => void }) {
  const busy = job?.busy ?? false;
  const written = summary && writtenAt ? new Date(writtenAt) : null;
  return (
    <section className="dw-ai" aria-label="AI summary" aria-busy={busy}>
      <div className="flex items-center justify-between gap-3">
        <h3>
          <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
          <span>
            AI summary
            {written ? <> · written <time dateTime={writtenAt!} suppressHydrationWarning>{format(written, isToday(written) ? "h:mm a" : "d MMM, h:mm a")}</time></> : null}
          </span>
        </h3>
        {aiOn ? (
          <button type="button" disabled={busy} onClick={onUpdate}>
            <RefreshCw className={busy ? "size-3.5 motion-safe:animate-spin" : "size-3.5"} aria-hidden="true" />
            {busy ? "Writing…" : summary ? "Update" : "Write summary"}
          </button>
        ) : null}
      </div>
      <div aria-live="polite">
        {summary ? <SummaryBody text={summary} /> : null}
        {job?.error ? (
          <p className="dw-ai-note">{job.error}{/Profile/.test(job.error) ? <> <Link href="/profile?section=ai">Open AI settings</Link></> : null}</p>
        ) : !summary ? (
          <p className="dw-ai-note">{!aiOn ? <>AI isn’t set up. <Link href="/profile?section=ai">Add a key in Profile</Link></> : busy ? "Reading your day…" : "Not written yet."}</p>
        ) : stale && !busy ? <p className="dw-ai-note">The day changed after this was written.</p> : null}
      </div>
    </section>
  );
}

const TONE_ICON: Record<SummaryTone, typeof Clock> = { done: CircleCheck, due: Clock, follow: MessageCircle };

/** The gist on its own line, then Done / Still due / Follow-ups, each with its own colour. */
function SummaryBody({ text }: { text: string }) {
  const { gist, groups } = summaryParts(text);
  return (
    <>
      {gist ? <p className="dw-gist">{gist}</p> : null}
      {groups.map((group, index) => {
        const Icon = group.tone ? TONE_ICON[group.tone] : null;
        return (
          <div key={index} className="dw-ai-group" data-tone={group.tone ?? undefined}>
            {group.title ? <h4>{Icon ? <Icon className="size-3.5 shrink-0" aria-hidden="true" /> : null}{group.title}</h4> : null}
            <ul>{group.items.map((item, at) => <li key={at}>{item}</li>)}</ul>
          </div>
        );
      })}
    </>
  );
}

/** Markdown as plain words: the panel is a preview, not the reader. */
export const plain = (text: string) => text.replace(/\*\*|__|`/g, "").replace(/^(\s*)[-*] /gm, "$1• ").replace(/^#+ /gm, "").replace(/\n{2,}/g, "\n");
