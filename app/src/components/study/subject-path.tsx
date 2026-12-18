"use client";

import { ArrowDown, ArrowLeft, ArrowUp, Check, ExternalLink, FileText, LibraryBig, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import {
  addStudyChapters,
  deleteStudyChapter,
  deleteStudySubject,
  moveStudyChapter,
  renameStudyChapter,
  setStudyChapterFinished,
  unlinkStudyChapter,
} from "@/actions/study";
import { cn } from "@/components/cn";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/result";
import { studyColorHex } from "@/lib/study-colors";

import { LinkPicker } from "./link-picker";
import { SubjectDetailsDialog } from "./subject-dialogs";
import { STATE_LABEL, chapterStates, checkpointText, plural, type ChapterDetail, type ChapterState, type LinkChoice, type SubjectDetail } from "./types";

/** /study/[subjectId]: the chapters as a path down to the checkpoint, and the chosen chapter beside it. */
export function SubjectPath({ subject, pages, resources }: { subject: SubjectDetail; pages: LinkChoice[]; resources: LinkChoice[] }) {
  const router = useRouter();
  const states = chapterStates(subject.chapters);
  const done = states.filter((s) => s === "done").length;
  const total = subject.chapters.length;
  const left = total - done;
  const checkpoint = checkpointText(subject);

  const [pickedId, setPickedId] = useState<string | null>(null);
  // The chapter you picked; else the one in progress; else the first.
  const pickedIndex = subject.chapters.findIndex((c) => c.id === pickedId);
  const selectedIndex = pickedIndex >= 0 ? pickedIndex : Math.max(0, states.indexOf("now"));
  const selected = subject.chapters[selectedIndex] ?? null;
  const panelRef = useRef<HTMLElement>(null);

  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const pick = (id: string) => {
    setPickedId(id);
    // Below 1024 the panel sits under the path: bring it into view.
    if (window.matchMedia("(max-width: 63.999rem)").matches) {
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" }));
    }
  };

  const removeSubject = async () => {
    const result = await deleteStudySubject({ subjectId: subject.id });
    if (!result.ok) return void toast.error(result.error.message);
    toast.success(`Deleted “${subject.name}”`);
    router.push("/study");
  };

  return (
    <div className="tk-focus st" style={{ "--st": studyColorHex(subject.color) } as React.CSSProperties}>
      <Link href="/study" className="st-back">
        <ArrowLeft aria-hidden="true" />
        All subjects
      </Link>

      <header className="st-hero">
        <div className="st-hero-main">
          <h1>{subject.name}</h1>
          <div className="st-progress">
            <div className="st-progress-bar" role="progressbar" aria-label="Chapters finished" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
              <span style={{ width: total ? `${(done / total) * 100}%` : "0%" }} />
            </div>
            <span>{total ? `${done} of ${plural(total, "chapter")} finished` : "No chapters yet"}</span>
          </div>
        </div>
        <div className="st-hero-side">
          {checkpoint ? (
            <div className="st-checkpoint">
              <span className="st-diamond" aria-hidden="true" />
              <div>
                <b>{checkpoint}</b>
                <span>{left === 0 ? (total ? "Every chapter finished" : "Add chapters to get there") : `${plural(left, "chapter")} to go`}</span>
              </div>
            </div>
          ) : null}
          <div className="st-hero-actions">
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
              <Pencil aria-hidden="true" />
              Details
            </Button>
            <Button variant="ghost" size="sm" iconOnly aria-label="Delete subject" onClick={() => setDeleting(true)}>
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        </div>
      </header>

      <div className="st-layout">
        <section aria-labelledby="st-chapters-h" className="st-path-col">
          <h2 id="st-chapters-h">Chapters</h2>
          {total ? (
            <ol className="st-path">
              {subject.chapters.map((chapter, i) => (
                <li key={chapter.id} className={`is-${states[i]}`}>
                  <span className="st-node" aria-hidden="true">{states[i] === "done" ? <Check /> : i + 1}</span>
                  <button type="button" className={cn("st-step", i === selectedIndex && "is-selected")} aria-pressed={i === selectedIndex} onClick={() => pick(chapter.id)}>
                    <span className="st-step-title">{chapter.title}</span>
                    <span className="st-step-meta">{linkCounts(chapter)}</span>
                    <StatePill state={states[i]} />
                  </button>
                </li>
              ))}
              {checkpoint ? (
                <li className="st-path-end">
                  <span className="st-node" aria-hidden="true"><span className="st-diamond" /></span>
                  <div className="st-step is-end"><span className="st-step-title">{checkpoint}</span></div>
                </li>
              ) : null}
            </ol>
          ) : (
            <p className="st-muted">No chapters yet. Write them below, one per line.</p>
          )}
          <AddChapters subjectId={subject.id} first={total === 0} />
        </section>

        {selected ? (
          <ChapterPanel
            key={selected.id}
            panelRef={panelRef}
            chapter={selected}
            state={states[selectedIndex]}
            number={selectedIndex + 1}
            isFirst={selectedIndex === 0}
            isLast={selectedIndex === total - 1}
            pages={pages}
            resources={resources}
            onRemoved={() => setPickedId(null)}
          />
        ) : null}
      </div>

      <SubjectDetailsDialog subject={editing ? subject : null} onClose={() => setEditing(false)} />
      <ConfirmationDialog
        open={deleting}
        title={`Delete “${subject.name}”?`}
        description="Its chapters go with it. The note pages and resources they link to stay where they are."
        confirmLabel="Delete subject"
        destructive
        onConfirm={removeSubject}
        onCancel={() => setDeleting(false)}
      />
    </div>
  );
}

function linkCounts(chapter: ChapterDetail) {
  const pages = chapter.links.filter((l) => l.kind === "page").length;
  const resources = chapter.links.length - pages;
  return `${plural(pages, "page")} · ${plural(resources, "resource")}`;
}

function StatePill({ state }: { state: ChapterState }) {
  return <span className={cn("st-state", `is-${state}`)}>{STATE_LABEL[state]}</span>;
}

/** Runs an action, says what went wrong, and refreshes the page on success. */
function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (action: () => Promise<ActionResult<unknown>>, done?: () => void) =>
    start(async () => {
      const result = await action();
      if (!result.ok) return void toast.error(result.error.message);
      done?.();
      router.refresh();
    });
  return [pending, run] as const;
}

function ChapterPanel({
  panelRef,
  chapter,
  state,
  number,
  isFirst,
  isLast,
  pages,
  resources,
  onRemoved,
}: {
  panelRef: React.RefObject<HTMLElement | null>;
  chapter: ChapterDetail;
  state: ChapterState;
  number: number;
  isFirst: boolean;
  isLast: boolean;
  pages: LinkChoice[];
  resources: LinkChoice[];
  onRemoved: () => void;
}) {
  const [pending, run] = useRun();
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(chapter.title);
  const [deleting, setDeleting] = useState(false);
  const [picking, setPicking] = useState<"page" | "resource" | null>(null);

  const pageLinks = chapter.links.filter((l) => l.kind === "page");
  const resourceLinks = chapter.links.filter((l) => l.kind === "resource");
  const linkedIds = new Set(chapter.links.map((l) => l.targetId));

  const rename = (event: React.FormEvent) => {
    event.preventDefault();
    run(() => renameStudyChapter({ chapterId: chapter.id, title }), () => setRenaming(false));
  };

  return (
    <aside ref={panelRef} aria-labelledby="st-panel-h" className="st-panel">
      <div className="st-panel-head">
        <span className="st-eyebrow">Chapter {number}</span>
        {renaming ? (
          <form onSubmit={rename} className="st-rename">
            <Input aria-label="Chapter name" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} autoFocus />
            <Button type="submit" size="sm" loading={pending}>Save</Button>
            <Button variant="ghost" size="sm" onClick={() => { setRenaming(false); setTitle(chapter.title); }}>Cancel</Button>
          </form>
        ) : (
          <h2 id="st-panel-h">{chapter.title}</h2>
        )}
        <StatePill state={state} />
      </div>

      <LinkGroup title="Note pages" icon={FileText} links={pageLinks} empty="No pages linked yet." onAdd={() => setPicking("page")} addLabel="Link a page" run={run} />
      <LinkGroup title="Resources" icon={LibraryBig} links={resourceLinks} empty="No resources linked yet." onAdd={() => setPicking("resource")} addLabel="Link a resource" run={run} />

      <div className="st-panel-actions">
        <Button
          variant={chapter.finished ? "secondary" : "primary"}
          loading={pending}
          onClick={() => run(() => setStudyChapterFinished({ chapterId: chapter.id, finished: !chapter.finished }), () => toast.success(chapter.finished ? "Marked not finished" : "Chapter finished"))}
        >
          {chapter.finished ? <RotateCcw aria-hidden="true" /> : <Check aria-hidden="true" />}
          {chapter.finished ? "Mark not finished" : "Mark as finished"}
        </Button>
        <div className="st-panel-tools">
          <Button variant="ghost" size="sm" iconOnly aria-label="Rename chapter" onClick={() => setRenaming(true)}><Pencil aria-hidden="true" /></Button>
          <Button variant="ghost" size="sm" iconOnly aria-label="Move chapter up" disabled={isFirst || pending} onClick={() => run(() => moveStudyChapter({ chapterId: chapter.id, direction: "up" }))}><ArrowUp aria-hidden="true" /></Button>
          <Button variant="ghost" size="sm" iconOnly aria-label="Move chapter down" disabled={isLast || pending} onClick={() => run(() => moveStudyChapter({ chapterId: chapter.id, direction: "down" }))}><ArrowDown aria-hidden="true" /></Button>
          <Button variant="ghost" size="sm" iconOnly aria-label="Delete chapter" onClick={() => setDeleting(true)}><Trash2 aria-hidden="true" /></Button>
        </div>
      </div>

      {picking ? (
        <LinkPicker chapter={chapter} kind={picking} choices={picking === "page" ? pages : resources} linkedIds={linkedIds} onClose={() => setPicking(null)} />
      ) : null}
      <ConfirmationDialog
        open={deleting}
        title={`Delete “${chapter.title}”?`}
        description="The note pages and resources it links to stay where they are."
        confirmLabel="Delete chapter"
        destructive
        onConfirm={() => run(() => deleteStudyChapter({ chapterId: chapter.id }), () => { setDeleting(false); onRemoved(); })}
        onCancel={() => setDeleting(false)}
      />
    </aside>
  );
}

function LinkGroup({
  title,
  icon: Icon,
  links,
  empty,
  onAdd,
  addLabel,
  run,
}: {
  title: string;
  icon: typeof FileText;
  links: ChapterDetail["links"];
  empty: string;
  onAdd: () => void;
  addLabel: string;
  run: ReturnType<typeof useRun>[1];
}) {
  return (
    <section className="st-links">
      <h3>{title}</h3>
      {links.length ? (
        <ul>
          {links.map((link) => (
            <li key={link.id}>
              <Icon aria-hidden="true" />
              {link.kind === "resource" && link.external ? (
                <a href={link.href} target="_blank" rel="noreferrer" className="st-link">
                  <b>{link.title}</b>
                  <span>{link.where}<ExternalLink aria-label="(opens in a new tab)" /></span>
                </a>
              ) : (
                <Link href={link.href} className="st-link">
                  <b>{link.title}</b>
                  <span>{link.where}</span>
                </Link>
              )}
              <button type="button" className="st-unlink" aria-label={`Remove link to ${link.title}`} onClick={() => run(() => unlinkStudyChapter({ linkId: link.id }))}>
                <X aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="st-muted">{empty}</p>
      )}
      <button type="button" className="st-add-link" onClick={onAdd}>
        <Plus aria-hidden="true" />
        {addLabel}
      </button>
    </section>
  );
}

/** "Add chapters": one per line, added to the end of the path. */
function AddChapters({ subjectId, first }: { subjectId: string; first: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(first);
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <button type="button" className="st-add-link st-add-chapters" onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        Add chapters
      </button>
    );
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(undefined);
    start(async () => {
      const result = await addStudyChapters({ subjectId, chapters: text });
      if (!result.ok) return setError(result.error.fields?.chapters ?? result.error.message);
      setText("");
      if (!first) setOpen(false);
      router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="st-add-form">
      <Field label="Add chapters" htmlFor="st-add-chapters" hint="One per line. They go at the end of the path." error={error}>
        <Textarea id="st-add-chapters" value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder={"Eigenvalues\nDiagonalisation"} autoFocus={!first} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={pending} disabled={!text.trim()}>Add</Button>
        {first ? null : <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>}
      </div>
    </form>
  );
}
