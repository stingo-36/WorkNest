"use client";

import { ArrowLeft, ArrowRight, FileText, Pencil, Plus, Search, Star } from "lucide-react";
import Link from "next/link";
import { useState, type CSSProperties } from "react";

import { toggleNoteFavorite } from "@/actions/notes";
import { cn } from "@/components/cn";
import { PageTitle } from "@/components/notes/PageTitle";
import { NoteIcon } from "@/components/notes/NoteIcon";
import type { NoteSummary } from "@/lib/notes";

export type LibraryNote = Pick<NoteSummary, "id" | "title" | "description" | "iconName" | "iconLibrary" | "favorite" | "sections"> & {
  /** Its public link is on. */
  shared: boolean;
  /** the notebook's own colour, filling its tile in the list */
  accent: string;
  /** `noteCover()`: the colours of the card's cover */
  cover: Record<string, string>;
  updatedLabel: string;
};

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const pagesIn = (note: LibraryNote) => note.sections.reduce((sum, section) => sum + section.pages.length, 0);
const VIEWS = ["Recent", "A to Z", "Starred"] as const;
/** Sections on the card before "Show more" (owner, 2026-12-10). */
const SECTION_LIMIT = 6;

/**
 * Notes, the list (2026-12-10): every notebook on the left, and the picked one on
 * the right under a cover in its language's colour, with its sections and their
 * pages. A page name opens that page. Search finds notebooks, sections and pages,
 * client-side. Phones show one half at a time.
 */
export function NoteLibrary({ notes, last }: { notes: LibraryNote[]; last: { noteId: string; pageId: string } | null }) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<(typeof VIEWS)[number]>("Recent");
  const [pickedId, setPickedId] = useState<string | null>(null);
  /** Phones: the picked notebook is open in place of the list. */
  const [inside, setInside] = useState(false);
  const [allSections, setAllSections] = useState(false);

  const q = query.trim().toLowerCase();
  const has = (text: string) => text.toLowerCase().includes(q);
  const matches = (note: LibraryNote) => note.sections.reduce((sum, section) => sum + section.pages.filter((page) => has(page.title)).length, 0);

  // Searching looks through every notebook, whichever view is picked.
  const shown = q
    ? notes.filter((note) => has(note.title) || has(note.description ?? "") || note.sections.some((section) => has(section.title)) || matches(note) > 0)
    : view === "Starred"
      ? notes.filter((note) => note.favorite)
      : view === "A to Z"
        ? notes.toSorted((a, b) => a.title.localeCompare(b.title))
        : notes;
  const picked = shown.find((note) => note.id === pickedId) ?? shown[0] ?? null;

  const search = (text: string) => {
    setQuery(text);
    setInside(false);
  };

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="page-title mr-auto">Notes</h1>
        {notes.length ? (
          <label className="nt-find max-md:order-last max-md:w-full md:w-96 md:shrink">
            <Search aria-hidden="true" className="size-4 shrink-0" />
            <span className="sr-only">Search notebooks and pages</span>
            <input type="search" value={query} onChange={(event) => search(event.target.value)} placeholder="Search notebooks and pages" />
          </label>
        ) : null}
        <Link href="/notes/new" className="nt-btn"><Plus aria-hidden="true" /> New notebook</Link>
      </header>

      {notes.length === 0 ? (
        <section className="flex flex-col items-center gap-2 rounded-2xl bg-surface px-6 py-16 text-center">
          <FileText aria-hidden="true" className="size-8 text-text-muted" />
          <h2 className="text-xl font-bold text-text">No notebooks yet</h2>
          <p className="max-w-[48ch] text-base text-text-muted">A notebook holds sections, and each section holds pages. Start one for whatever you are learning.</p>
          <Link href="/notes/new" className="nt-btn mt-3"><Plus aria-hidden="true" /> New notebook</Link>
        </section>
      ) : (
        <>
          <ContinueReading notes={notes} last={last} />
          <div className="grid min-w-0 items-start gap-5 md:grid-cols-[minmax(16rem,20rem)_minmax(0,1fr)]">
            <section aria-label="Notebooks" className={cn("min-w-0", inside && "max-md:hidden")}>
              <div role="group" aria-label="Show" className="mb-2.5 flex gap-1">
                {VIEWS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={!q && view === name}
                    onClick={() => { setView(name); search(""); }}
                    className="min-h-11 cursor-pointer rounded-lg px-3 text-sm font-semibold text-text-muted transition-colors hover:bg-surface-2 aria-pressed:bg-[var(--c-sidebar)] aria-pressed:text-sidebar-fg md:min-h-8"
                  >
                    {name}
                  </button>
                ))}
              </div>
              <ul className="flex flex-col gap-1">
                {shown.map((note) => (
                  <NotebookRow
                    key={note.id}
                    note={note}
                    current={note === picked}
                    found={q ? matches(note) : 0}
                    onPick={() => { setPickedId(note.id); setInside(true); setAllSections(false); }}
                  />
                ))}
              </ul>
              {shown.length === 0 ? (
                <p role="status" className="px-2.5 py-4 text-base text-text-muted">
                  {q ? "Nothing matches that search. " : "Nothing starred yet. Use the star beside a notebook. "}
                  {q ? <button type="button" onClick={() => search("")} className="nt-link">Clear search</button> : null}
                </p>
              ) : null}
            </section>

            {picked ? (
              <section aria-label={picked.title} className={cn("min-w-0", !inside && "max-md:hidden")}>
                <button type="button" onClick={() => setInside(false)} className="nt-btn mb-3.5 md:hidden" data-tone="quiet">
                  <ArrowLeft aria-hidden="true" /> All notebooks
                </button>
                <div className="overflow-hidden rounded-2xl bg-surface">
                  <Cover note={picked} />
                  <Contents note={picked} q={q} all={allSections || q !== ""} onToggle={() => setAllSections((on) => !on)} />
                </div>
              </section>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

const iconOf = (note: LibraryNote) => (note.iconLibrary && note.iconName ? { library: note.iconLibrary, name: note.iconName } : null);

/** The page last read on this device, if it still exists. */
function ContinueReading({ notes, last }: { notes: LibraryNote[]; last: { noteId: string; pageId: string } | null }) {
  const note = notes.find((row) => row.id === last?.noteId);
  const section = note?.sections.find((row) => row.pages.some((page) => page.id === last?.pageId));
  const page = section?.pages.find((row) => row.id === last?.pageId);
  if (!note || !section || !page) return null;
  return (
    <Link
      href={`/notes/${note.id}#page-${page.id}`}
      className="flex min-w-0 items-center gap-3.5 rounded-2xl bg-[var(--c-sidebar)] px-4 py-3.5 text-sidebar-fg transition-colors hover:bg-[var(--c-sidebar-2)]"
    >
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-[var(--c-sidebar-2)]">
        <NoteIcon icon={iconOf(note)} className="size-5" fallback={<FileText className="size-5" />} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm text-sidebar-muted">Continue reading</span>
        <span className="truncate text-lg font-semibold"><PageTitle title={page.title} /></span>
        <span className="truncate text-sm text-sidebar-muted">{note.title}, {section.title}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5 text-base font-semibold max-md:hidden">Open <ArrowRight aria-hidden="true" className="size-4" /></span>
    </Link>
  );
}

function NotebookRow({ note, current, found, onPick }: { note: LibraryNote; current: boolean; found: number; onPick: () => void }) {
  return (
    <li className={cn("flex items-center rounded-xl pr-1.5 transition-colors", current ? "hover:bg-surface-2 md:bg-primary-subtle md:hover:bg-primary-subtle" : "hover:bg-surface-2")}>
      <button type="button" onClick={onPick} aria-current={current ? "true" : undefined} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left">
        <span aria-hidden="true" style={{ background: note.accent, color: note.cover["--cover-ink"] }} className="grid size-10 shrink-0 place-items-center rounded-lg">
          <NoteIcon icon={iconOf(note)} className="size-5" fallback={<FileText className="size-5" />} />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-md font-semibold text-text">{note.title}</span>
          <span className="truncate text-sm text-text-muted">
            {found ? plural(found, "matching page") : `${plural(pagesIn(note), "page")}, edited ${note.updatedLabel}${note.shared ? ", public" : ""}`}
          </span>
        </span>
      </button>
      <form action={toggleNoteFavorite} className="shrink-0">
        <input type="hidden" name="id" value={note.id} />
        <button type="submit" aria-pressed={note.favorite} aria-label={`Star ${note.title}`} title={note.favorite ? "Starred" : "Star"} className="nt-icon">
          <Star aria-hidden="true" className={cn(note.favorite && "fill-current")} />
        </button>
      </form>
    </li>
  );
}

function Cover({ note }: { note: LibraryNote }) {
  const icon = iconOf(note);
  return (
    <header style={note.cover as CSSProperties} className="nt-cover relative flex min-h-32 flex-wrap items-center gap-4 overflow-hidden px-4 py-5 md:px-7">
      <span aria-hidden="true" className="nt-watermark"><NoteIcon icon={icon} className="size-48" fallback={<FileText className="size-48" strokeWidth={1.5} />} /></span>
      <NoteIcon icon={icon} className="relative size-11" fallback={<FileText aria-hidden="true" className="relative size-11 shrink-0" />} />
      <div className="relative min-w-0 flex-[1_1_12rem]">
        <h2 className="nt-name text-3xl leading-tight font-bold text-balance md:text-4xl">{note.title}</h2>
        {note.description ? <p className="mt-1 line-clamp-2 text-base">{note.description}</p> : null}
      </div>
      <div className="relative flex gap-2">
        <Link href={`/notes/${note.id}/edit`} className="nt-btn" data-tone="white"><Pencil aria-hidden="true" /> Edit</Link>
        <Link href={`/notes/${note.id}`} className="nt-btn" data-tone="dark">Open notebook</Link>
      </div>
    </header>
  );
}

function Contents({ note, q, all, onToggle }: { note: LibraryNote; q: string; all: boolean; onToggle: () => void }) {
  const sections = all ? note.sections : note.sections.slice(0, SECTION_LIMIT);
  const hidden = note.sections.length - SECTION_LIMIT;
  return (
    <div className="px-4 py-5 md:px-7 md:py-6">
      {note.sections.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(13rem,100%),1fr))] gap-x-7 gap-y-6">
          {sections.map((section) => (
            <div key={section.id} className="min-w-0">
              <h3 className="border-b border-border pb-2 text-lg font-bold break-words text-text" style={{ fontFamily: "var(--font-heading)" }}>{section.title}</h3>
              {section.pages.length ? (
                <ul className="pt-1">
                  {section.pages.map((page) => {
                    const hit = q !== "" && page.title.toLowerCase().includes(q);
                    return (
                      <li key={page.id}>
                        <Link
                          href={`/notes/${note.id}#page-${page.id}`}
                          className={cn("-mx-2 flex min-h-11 items-center rounded-md px-2 py-1.5 text-base text-text transition-colors hover:bg-primary-subtle md:min-h-9", hit && "bg-primary-subtle font-semibold")}
                        >
                          <span className="min-w-0 break-words"><PageTitle title={page.title} /></span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="py-2.5 text-base text-text-muted">No pages yet</p>}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-base text-text-muted">Nothing inside yet. <Link href={`/notes/${note.id}/edit`} className="nt-link">Add a section</Link></p>
      )}
      {!q && hidden > 0 ? (
        <button type="button" aria-expanded={all} onClick={onToggle} className="mt-5 min-h-11 w-full cursor-pointer rounded-lg bg-primary-subtle text-base font-semibold text-accent-text transition-colors hover:bg-surface-3">
          {all ? "Show fewer sections" : `Show ${plural(hidden, "more section")}`}
        </button>
      ) : null}
      <p className="mt-6 text-sm text-text-muted">{plural(note.sections.length, "section")}, {plural(pagesIn(note), "page")}, last edited {note.updatedLabel}</p>
    </div>
  );
}
