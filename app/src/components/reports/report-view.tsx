"use client";

import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { Check, CircleAlert, Copy, Pencil, Plus, RefreshCw, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { editReport, generateReport } from "@/actions/reports";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Field } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { parseReport, reportToHtml, reportToText, type ParsedReport, type ReportLine } from "@/components/reports/report-format";

/** A page on the shelf: a report's dates ("from..to"), or a sprint with no report yet. `outline` draws its small page; null = no report yet. */
type PageOption = { key: string; label: string; end: string; current: boolean; logCount: number; outline: ReportLine[] | null };
/** The dates open on the page. */
type OpenRange = { key: string; from: string; to: string; label: string };
type Report = { content: string; model: string | null; generatedAt: string; editedAt: string | null };

const TONES = 7;
/** Each report's own colour, counted from the oldest so a new sprint doesn't change the others. */
const toneOf = (pages: PageOption[], key: string) => Math.max(0, pages.length - 1 - pages.findIndex((page) => page.key === key)) % TONES;
/** Longest range New report takes, as lib/reports.ts. */
const MAX_RANGE_DAYS = 366;

/**
 * /reports — a "5-15 Report" per date range in the user's doc format, written on
 * demand by AI (OpenRouter) or typed by hand, and stored. New report picks a From
 * and To date and how to write it (2026-12-17). Every report, and every sprint with
 * logs, is a small page on a desk; the chosen one lies open below it
 * in the user's Google Doc layout, its actions beside it. The clipboard gets rich
 * HTML with the doc's own styles, so a paste lands as-is.
 */
export function ReportView({ range, pages, logDays, today, report, blank, stale, aiOn }: { range: OpenRange; pages: PageOption[]; /** Every day with a work log, "YYYY-MM-DD": New report counts them. */ logDays: string[]; today: string; report: Report | null; /** The empty layout a report typed by hand starts from. */ blank: string; stale: boolean; aiOn: boolean }) {
  const sprintKey = range.key;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState<"doc" | "text" | null>(null);
  const parsed = useMemo(() => (report ? parseReport(report.content) : null), [report]);
  const selected = pages.find((page) => page.key === sprintKey);
  // Edit (2026-11-21): the report's Markdown beside a live preview; Save stores it.
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, startSaving] = useTransition();
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  // Edit errors sit under the text box; the banner above is about generating.
  const [editError, setEditError] = useState<string>();
  const [adding, setAdding] = useState(false);
  // New report was asked for other dates: what to do once they are open.
  const [next, setNext] = useState<{ key: string; by: "ai" | "hand" } | null>(null);
  const draftParsed = useMemo(() => (editing ? parseReport(draft) : null), [editing, draft]);

  function startEdit() {
    setDraft(report?.content ?? blank);
    setEditError(undefined);
    setEditing(true);
  }

  function saveEdit() {
    if (!draft.trim()) { setEditError(report ? "The report can't be empty. Cancel and use Write again to start over." : "Write something first."); return; }
    if (draft === (report?.content ?? blank)) {
      if (report) setEditing(false);
      else setEditError("Write something first.");
      return;
    }
    startSaving(async () => {
      const result = await editReport({ from: range.from, to: range.to, content: draft });
      if (!result.ok) { setEditError(result.error.message); return; }
      toast.success("Report saved");
      setEditing(false);
      router.refresh();
    });
  }

  function generate() {
    // An edited report would lose the edits: ask first.
    if (report?.editedAt && !confirmRegenerate) { setConfirmRegenerate(true); return; }
    setConfirmRegenerate(false);
    setError(undefined);
    startTransition(async () => {
      const result = await generateReport({ from: range.from, to: range.to });
      if (!result.ok) { setError(result.error.message); return; }
      toast.success(report ? "Report written again" : "Report written");
      router.refresh();
    });
  }

  /** "open": the dates already have a report, so just show it. */
  function add(key: string, by: "ai" | "hand" | "open") {
    setAdding(false);
    setError(undefined);
    if (by !== "open") setNext({ key, by });
    if (key !== sprintKey) router.push(`/reports?range=${key}`);
  }
  const ready = next?.key === sprintKey ? next.by : null;
  useEffect(() => {
    if (!ready) return;
    // After this render: both start from the sprint that is on the page now.
    const timer = window.setTimeout(() => {
      setNext(null);
      if (ready === "ai") generate(); else startEdit();
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  /** "doc" = formatted for Google Docs (rich HTML + text fallback); "text" = plain text only. */
  async function copy(kind: "doc" | "text") {
    if (!parsed) return;
    const plain = reportToText(parsed);
    try {
      if (kind === "doc" && typeof ClipboardItem !== "undefined") {
        const html = reportToHtml(parsed);
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([plain], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(plain);
      }
      setCopied(kind);
      toast.success(kind === "doc" ? "Report copied — paste it into your doc" : "Report copied as plain text");
      setTimeout(() => setCopied(null), 1800);
    } catch {
      toast.error("Couldn't copy — your browser blocked clipboard access");
    }
  }

  const missing = pages.filter((entry) => !entry.current && !entry.outline && entry.logCount);
  const logs = (count: number) => `${count} ${count === 1 ? "log" : "logs"}`;
  const day = (iso: string) => <time dateTime={iso} suppressHydrationWarning>{format(new Date(iso), "d MMM yyyy, h:mm a")}</time>;

  return (
    <div className="dk tk-focus">
      <div className="dk-desk" data-tone={toneOf(pages, sprintKey)}>
        <div className="dk-head">
          <h1>Reports</h1>
          {missing.length ? <p>{missing.length === 1 ? `${missing[0]!.label} has no report yet.` : `${missing.length} finished sprints have no report yet.`}</p> : null}
          <Button size="lg" className="dk-new" disabled={editing || pending} onClick={() => setAdding(true)}><Plus aria-hidden="true" />New report</Button>
        </div>
        <ReportShelf pages={pages} current={sprintKey} disabled={editing || pending} onPick={(key) => router.push(`/reports?range=${key}`)} />
      </div>

      <section aria-labelledby="report-heading" aria-busy={pending} className="dk-work" data-tone={toneOf(pages, sprintKey)} data-editing={editing || undefined}>
        {editing ? (
          <div className="dk-edit">
            <div className="flex min-w-0 flex-col gap-2">
              <h2 id="report-heading">{report ? "Edit" : "New report,"} {range.label}</h2>
              <label htmlFor="report-markdown" className="text-sm font-semibold text-text">Report text</label>
              <p id="report-markdown-hint" className="text-sm text-text-muted">
                <code>##</code> section, <code>###</code> ticket or group, <code>-</code> bullet, <code>**bold**</code>. ⌘/Ctrl + Enter saves.
              </p>
              <textarea
                id="report-markdown"
                autoFocus
                value={draft}
                maxLength={15000}
                aria-describedby="report-markdown-hint"
                aria-invalid={editError ? true : undefined}
                onChange={(event) => { setDraft(event.target.value); setEditError(undefined); }}
                onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); saveEdit(); } }}
              />
              {editError ? <p role="alert" className="text-sm font-semibold text-danger">{editError}</p> : null}
              <div className="flex flex-wrap gap-2">
                <Button onClick={saveEdit} loading={saving}><Check aria-hidden="true" />Save report</Button>
                <Button variant="secondary" onClick={() => { setEditing(false); setEditError(undefined); }} disabled={saving}>Cancel</Button>
              </div>
            </div>
            <div className="dk-paper">{draftParsed ? <ReportDocument report={draftParsed} /> : null}</div>
          </div>
        ) : (
          <>
            <div className="dk-paper">
              {parsed ? <ReportDocument report={parsed} /> : (
                <div className="dk-empty">
                  <p className="dk-empty-title">{pending ? "Writing the report…" : !selected?.logCount ? "No work logs yet" : selected.current ? "These dates are still going" : "No report yet"}</p>
                  <p>
                    {!selected?.logCount
                      ? selected?.current ? "Log some days in these dates first, then come back to write the report." : "These dates have no work logs, but you can still write the report yourself."
                      : selected.current
                        ? `You have ${logs(selected.logCount)} so far. You can write it now, and again after ${selected.end}.`
                        : `Your ${logs(selected.logCount)} from these dates can be turned into one.`}
                  </p>
                  {aiOn && selected?.logCount ? (
                    <Button size="lg" onClick={generate} loading={pending}>
                      {pending ? null : <Sparkles aria-hidden="true" />}
                      {pending ? "Writing…" : selected.current ? "Write it now" : "Write report"}
                    </Button>
                  ) : null}
                  {pending ? null : <Button variant="secondary" size="lg" onClick={startEdit}><Pencil aria-hidden="true" />Write it myself</Button>}
                </div>
              )}
            </div>

            <aside className="dk-side" aria-label="This report">
              <h2 id="report-heading">{range.label}</h2>
              <p className="text-text-muted" aria-live="polite">
                {selected ? `${logs(selected.logCount)}. ` : null}
                {report ? <>Written by {report.model} on {day(report.generatedAt)}.{report.editedAt && report.editedAt !== report.generatedAt ? <> Edited {day(report.editedAt)}.</> : null}</> : null}
              </p>
              {!aiOn ? (
                <p role="status" className="dk-note">
                  <CircleAlert aria-hidden="true" />
                  <span>AI can write reports from your logs once it’s set up. Add your OpenRouter key in <Link href="/profile?section=ai">Profile → AI</Link>.</span>
                </p>
              ) : error ? (
                <p role="alert" className="dk-note">
                  <CircleAlert aria-hidden="true" />
                  <span>
                    {error} Nothing was written{report ? ", and your saved report is unchanged" : ""}.
                    {/Profile/.test(error) ? <> <Link href="/profile?section=ai">Open AI settings</Link></> : null}
                  </span>
                </p>
              ) : stale ? (
                <p role="status" className="dk-note"><CircleAlert aria-hidden="true" /><span>Logs in these dates changed after this was written. Write it again to include them.</span></p>
              ) : null}
              {report ? (
                <div className="dk-actions">
                  <Button onClick={() => void copy("doc")} disabled={pending || !parsed}>
                    {copied === "doc" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                    {copied === "doc" ? "Copied" : "Copy for Google Docs"}
                  </Button>
                  <Button variant="secondary" onClick={() => void copy("text")} disabled={pending || !parsed}>{copied === "text" ? "Copied" : "Copy as plain text"}</Button>
                  <Button variant="secondary" onClick={startEdit} disabled={pending}><Pencil aria-hidden="true" />Edit</Button>
                  <Button variant="secondary" onClick={generate} loading={pending} disabled={!aiOn || !selected?.logCount}>
                    {pending ? null : <RefreshCw aria-hidden="true" />}
                    {pending ? "Writing…" : "Write again"}
                  </Button>
                </div>
              ) : null}
            </aside>
          </>
        )}
      </section>

      {adding ? (
        <NewReport
          // Start from the dates on the page while they have no report, else this sprint.
          start={report ? pages.find((page) => page.current && !page.outline)?.key ?? `${today}..${today}` : sprintKey}
          pages={pages}
          logDays={logDays}
          today={today}
          aiOn={aiOn}
          onClose={() => setAdding(false)}
          onPick={add}
        />
      ) : null}

      <ConfirmationDialog
        open={confirmRegenerate}
        title="Write this report again?"
        description="You edited this report. Writing it again starts from your work logs, and your edits are lost."
        confirmLabel="Write again"
        destructive
        onConfirm={generate}
        onCancel={() => setConfirmRegenerate(false)}
      />
    </div>
  );
}

/** Pick the dates (From and To, 2026-12-17), then who writes it. Dates that already have a report open it instead. */
function NewReport({ start, pages, logDays, today, aiOn, onClose, onPick }: { start: string; pages: PageOption[]; logDays: string[]; today: string; aiOn: boolean; onClose: () => void; onPick: (key: string, by: "ai" | "hand" | "open") => void }) {
  const [from, setFrom] = useState(start.split("..")[0]!);
  const [to, setTo] = useState(start.split("..")[1]!);
  const key = `${from}..${to}`;
  const error = !from || !to ? "Pick both dates."
    : from > today ? "From can't be in the future."
    : to < from ? "To must be on or after From."
    : differenceInCalendarDays(parseISO(to), parseISO(from)) >= MAX_RANGE_DAYS ? "Pick at most a year."
    : null;
  const existing = error ? null : pages.find((page) => page.key === key && page.outline);
  // Keys are yyyy-MM-dd, so they compare as dates.
  const count = error ? 0 : logDays.filter((day) => day >= from && day <= to).length;
  const canAi = aiOn && count > 0;
  return (
    <Modal
      open
      onClose={onClose}
      title="New report"
      footer={
        existing ? (
          <Button onClick={() => onPick(key, "open")}>Open it</Button>
        ) : (
          <>
            <Button variant="secondary" disabled={Boolean(error)} onClick={() => onPick(key, "hand")}><Pencil aria-hidden="true" />Write it myself</Button>
            <Button disabled={Boolean(error) || !canAi} onClick={() => onPick(key, "ai")}><Sparkles aria-hidden="true" />Write with AI</Button>
          </>
        )
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="From" htmlFor="new-report-from">
          <Input id="new-report-from" type="date" value={from} max={today} required onChange={(event) => setFrom(event.target.value)} />
        </Field>
        <Field label="To" htmlFor="new-report-to" error={error && from ? error : undefined}>
          <Input id="new-report-to" type="date" value={to} min={from || undefined} required aria-invalid={error && from ? true : undefined} onChange={(event) => setTo(event.target.value)} />
        </Field>
      </div>
      <p className="mt-4 text-base text-text-muted" aria-live="polite">
        {error ? null
          : existing ? `These dates already have a report: ${existing.label}.`
          : `${count ? `${count} ${count === 1 ? "work log" : "work logs"}` : "No work logs"} in these dates. ${canAi ? "AI writes it from them. You can edit it after." : aiOn ? "AI has nothing to write from, so write it yourself." : "AI isn’t set up, so write it yourself, or add a key in Profile → AI first."}`}
      </p>
    </Modal>
  );
}

/** The reports and sprints as small pages, newest first. Scrolls sideways once they don't fit. */
function ReportShelf({ pages, current, disabled, onPick }: { pages: PageOption[]; current: string; disabled: boolean; onPick: (key: string) => void }) {
  const shelf = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const list = shelf.current;
    const page = list?.querySelector<HTMLElement>("[aria-pressed=true]")?.parentElement;
    if (!list || !page) return;
    const left = page.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft || left + page.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollLeft = left - (list.clientWidth - page.offsetWidth) / 2;
  }, [current]);

  return (
    <ul ref={shelf} className="dk-shelf" aria-label="Reports">
      {pages.map((sprint) => (
        <li key={sprint.key}>
          <button type="button" aria-pressed={sprint.key === current} disabled={disabled} onClick={() => onPick(sprint.key)}>
            <span className="dk-mini" data-tone={toneOf(pages, sprint.key)} data-empty={!sprint.outline || undefined}>
              {sprint.outline
                ? sprint.outline.map((line, index) => <i key={index} data-kind={line.kind} style={{ width: `${line.width}%` }} />)
                : <span>{sprint.current ? `${sprint.logCount} ${sprint.logCount === 1 ? "log" : "logs"} so far` : "Not written"}</span>}
            </span>
            <b>{sprint.label}</b>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The report in the doc's layout: centred title, section bands, bold groups, bullets. */
function ReportDocument({ report }: { report: ParsedReport }) {
  return (
    <article className="dk-doc">
      <header>
        <p>{report.title}</p>
        {report.dates ? <p>{report.dates}</p> : null}
      </header>
      {report.sections.map((section, index) => (
        <section key={index}>
          {section.heading ? <h3>{section.heading}</h3> : null}
          {section.groups.map((group, groupIndex) => (
            <div key={groupIndex}>
              {group.title ? <h4>{group.title}</h4> : null}
              {group.bullets.length ? <ul>{group.bullets.map((bullet, bulletIndex) => <li key={bulletIndex}>{bullet}</li>)}</ul> : null}
            </div>
          ))}
        </section>
      ))}
    </article>
  );
}
