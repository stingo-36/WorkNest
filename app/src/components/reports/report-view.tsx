"use client";

import { format } from "date-fns";
import { Check, CircleAlert, Copy, Pencil, Plus, RefreshCw, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { editReport, generateReport } from "@/actions/reports";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Field } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { parseReport, reportToHtml, reportToText, type ParsedReport, type ReportLine } from "@/components/reports/report-format";

/** `outline` draws the sprint's small page; null = no report yet. */
type SprintOption = { key: string; label: string; end: string; current: boolean; logCount: number; outline: ReportLine[] | null };
type Report = { content: string; model: string | null; generatedAt: string; editedAt: string | null };

const TONES = 7;
/** Each report's own colour, counted from the oldest so a new sprint doesn't change the others. */
const toneOf = (sprints: SprintOption[], key: string) => Math.max(0, sprints.length - 1 - sprints.findIndex((sprint) => sprint.key === key)) % TONES;

/**
 * /reports — a "5-15 Report" per sprint in the user's doc format, written on
 * demand by AI (OpenRouter) or typed by hand, and stored. New report picks a
 * sprint without one and how to write it (2026-12-17). Every sprint is a small page on a desk; the chosen one lies open below it
 * in the user's Google Doc layout, its actions beside it. The clipboard gets rich
 * HTML with the doc's own styles, so a paste lands as-is.
 */
export function ReportView({ sprintKey, sprints, earlier, report, blank, stale, aiOn }: { sprintKey: string; sprints: SprintOption[]; /** Earlier sprints with no logs or report: New report offers them too. */ earlier: SprintOption[]; report: Report | null; /** The empty layout a report typed by hand starts from. */ blank: string; stale: boolean; aiOn: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState<"doc" | "text" | null>(null);
  const parsed = useMemo(() => (report ? parseReport(report.content) : null), [report]);
  const selected = sprints.find((s) => s.key === sprintKey);
  // Edit (2026-11-21): the report's Markdown beside a live preview; Save stores it.
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, startSaving] = useTransition();
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  // Edit errors sit under the text box; the banner above is about generating.
  const [editError, setEditError] = useState<string>();
  const [adding, setAdding] = useState(false);
  // New report was asked for another sprint: what to do once that sprint is open.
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
      const result = await editReport({ sprint: sprintKey, content: draft });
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
      const result = await generateReport({ sprint: sprintKey });
      if (!result.ok) { setError(result.error.message); return; }
      toast.success(report ? "Report written again" : "Report written");
      router.refresh();
    });
  }

  function add(key: string, by: "ai" | "hand") {
    setAdding(false);
    setError(undefined);
    setNext({ key, by });
    if (key !== sprintKey) router.push(`/reports?sprint=${key}`);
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

  const missing = sprints.filter((entry) => !entry.current && !entry.outline && entry.logCount);
  const logs = (count: number) => `${count} ${count === 1 ? "log" : "logs"}`;
  const day = (iso: string) => <time dateTime={iso} suppressHydrationWarning>{format(new Date(iso), "d MMM yyyy, h:mm a")}</time>;

  return (
    <div className="dk tk-focus">
      <div className="dk-desk" data-tone={toneOf(sprints, sprintKey)}>
        <div className="dk-head">
          <h1>Reports</h1>
          {missing.length ? <p>{missing.length === 1 ? `${missing[0]!.label} has no report yet.` : `${missing.length} finished sprints have no report yet.`}</p> : null}
          <Button size="lg" className="dk-new" disabled={editing || pending} onClick={() => setAdding(true)}><Plus aria-hidden="true" />New report</Button>
        </div>
        <SprintShelf sprints={sprints} current={sprintKey} disabled={editing || pending} onPick={(key) => router.push(`/reports?sprint=${key}`)} />
      </div>

      <section aria-labelledby="report-heading" aria-busy={pending} className="dk-work" data-tone={toneOf(sprints, sprintKey)} data-editing={editing || undefined}>
        {editing ? (
          <div className="dk-edit">
            <div className="flex min-w-0 flex-col gap-2">
              <h2 id="report-heading">{report ? "Edit" : "New report,"} {selected?.label}</h2>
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
                  <p className="dk-empty-title">{pending ? "Writing the report…" : !selected?.logCount ? "No work logs yet" : selected.current ? "This sprint is still going" : "No report yet"}</p>
                  <p>
                    {!selected?.logCount
                      ? selected?.current ? "Log some days in this sprint first, then come back to write its report." : "This sprint has no work logs, but you can still write its report yourself."
                      : selected.current
                        ? `You have ${logs(selected.logCount)} so far. You can write it now, and again when the sprint ends on ${selected.end}.`
                        : `Your ${logs(selected.logCount)} from this sprint can be turned into one.`}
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
              <h2 id="report-heading">{selected?.label ?? "Report"}</h2>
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
                <p role="status" className="dk-note"><CircleAlert aria-hidden="true" /><span>Logs in this sprint changed after this was written. Write it again to include them.</span></p>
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

      {/* Keys are yyyy-MM-dd, so they sort by date. */}
      {adding ? <NewReport sprints={[...sprints, ...earlier].sort((a, b) => b.key.localeCompare(a.key))} preferred={sprintKey} aiOn={aiOn} onClose={() => setAdding(false)} onPick={add} /> : null}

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

/** Pick a sprint that has no report yet, then who writes it. */
function NewReport({ sprints, preferred, aiOn, onClose, onPick }: { sprints: SprintOption[]; preferred: string; aiOn: boolean; onClose: () => void; onPick: (key: string, by: "ai" | "hand") => void }) {
  const free = sprints.filter((sprint) => !sprint.outline);
  const [key, setKey] = useState((free.find((sprint) => sprint.key === preferred) ?? free[0])?.key ?? "");
  const chosen = free.find((sprint) => sprint.key === key);
  if (!chosen) {
    return (
      <Modal open onClose={onClose} title="New report">
        <p className="text-md text-text-muted">Every sprint from the last year already has a report. Open one to edit it, or come back when the next sprint starts.</p>
      </Modal>
    );
  }
  const canAi = aiOn && chosen.logCount > 0;
  return (
    <Modal
      open
      onClose={onClose}
      title="New report"
      footer={
        <>
          <Button variant="secondary" onClick={() => onPick(key, "hand")}><Pencil aria-hidden="true" />Write it myself</Button>
          <Button disabled={!canAi} onClick={() => onPick(key, "ai")}><Sparkles aria-hidden="true" />Write with AI</Button>
        </>
      }
    >
      <Field label="Sprint" htmlFor="new-report-sprint">
        <Select id="new-report-sprint" value={key} onChange={(event) => setKey(event.target.value)}>
          {free.map((sprint) => <option key={sprint.key} value={sprint.key}>{`${sprint.label}${sprint.current ? " (now)" : ""}, ${sprint.logCount ? `${sprint.logCount} ${sprint.logCount === 1 ? "log" : "logs"}` : "no logs"}`}</option>)}
        </Select>
      </Field>
      <p className="mt-4 text-base text-text-muted">
        {canAi ? "AI writes it from that sprint’s work logs. You can edit it after." : aiOn ? "This sprint has no work logs, so AI has nothing to write from. You can write it yourself." : "AI isn’t set up, so write it yourself, or add a key in Profile → AI first."}
      </p>
    </Modal>
  );
}

/** The sprints as small pages, newest first. Scrolls sideways once they don't fit. */
function SprintShelf({ sprints, current, disabled, onPick }: { sprints: SprintOption[]; current: string; disabled: boolean; onPick: (key: string) => void }) {
  const shelf = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const list = shelf.current;
    const page = list?.querySelector<HTMLElement>("[aria-pressed=true]")?.parentElement;
    if (!list || !page) return;
    const left = page.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft || left + page.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollLeft = left - (list.clientWidth - page.offsetWidth) / 2;
  }, [current]);

  return (
    <ul ref={shelf} className="dk-shelf" aria-label="Sprints">
      {sprints.map((sprint) => (
        <li key={sprint.key}>
          <button type="button" aria-pressed={sprint.key === current} disabled={disabled} onClick={() => onPick(sprint.key)}>
            <span className="dk-mini" data-tone={toneOf(sprints, sprint.key)} data-empty={!sprint.outline || undefined}>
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
