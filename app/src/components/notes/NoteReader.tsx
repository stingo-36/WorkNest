"use client";

import dynamic from "next/dynamic";
import type { JSONContent } from "@tiptap/core";
import { useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Globe, Maximize2, Minimize2, Pencil, Search, Share2, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { deleteNote, toggleNoteFavorite } from "@/actions/notes";
import { cn } from "@/components/cn";
import { PageTitle } from "@/components/notes/PageTitle";
import { ArtifactUrlContext } from "@/components/notes/ArtifactBlock";
import { ArtifactStudy } from "@/components/notes/ArtifactStudy";
import type { ArtifactAttrs } from "@/components/notes/editor-extensions";
import { NoteViewer } from "@/components/notes/NoteViewer";
import { SectionTabs } from "@/components/notes/SectionTabs";
// Opened on a click only, so it stays out of the first load.
const ShareDialog = dynamic(() => import("@/components/notes/ShareDialog").then((m) => m.ShareDialog));
import { isJumping, NOTE_SCROLL_END, smoothScrollTo } from "@/components/notes/smooth-scroll";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { artifactUrl, sharedArtifactUrl } from "@/lib/note-artifacts";
import { rememberLastPage } from "@/lib/notes";

export type ReaderPage = { id: string; title: string; content: unknown };
export type ReaderSection = { id: string; title: string; pages: ReaderPage[] };

const pageAnchor = (id: string) => `page-${id}`;
const sectionAnchor = (id: string) => `section-${id}`;

/** How far below the top of the screen a heading counts as "the one you're reading". */
const READING_LINE = 180;
/** Where a jumped-to page title lands: just below the phone header, or the top edge from lg. */
const landingOffset = () => (!document.querySelector(".nt-shared") && window.matchMedia("(min-width: 64rem)").matches ? 24 : 80);

/**
 * Reading view for one notebook (2026-12-10): a bar in its language's colour, its
 * sections as tabs, and every page of the open section one after another on one
 * white sheet. The list beside it finds any page in the notebook and follows the
 * one on screen. Page bodies mount lazily (see NoteViewer).
 *
 * With `sharedToken` it is someone reading the public link: no way back to the
 * owner's notes, no stars, trash or editing.
 *
 * `#page-…` and `#section-…` links open the right section first, from anywhere.
 */
export function NoteReader({
  note,
  icon,
  cover,
  iconColor,
  sections,
  shareToken: savedToken = null,
  sharedToken,
}: {
  note: { id: string; title: string; description: string | null; favorite: boolean; updatedLabel: string };
  icon: ReactNode;
  /** `noteCover()` */
  cover: Record<string, string>;
  iconColor: string;
  sections: ReaderSection[];
  /** Owner: the secret in this note's public link, null while it is private. */
  shareToken?: string | null;
  /** Visitor: the secret they came in with. */
  sharedToken?: string;
}) {
  const visitor = sharedToken !== undefined;
  const [shareToken, setShareToken] = useState(savedToken);
  const [sharing, setSharing] = useState(false);
  const urlOf = useMemo(() => (sharedToken === undefined ? artifactUrl : sharedArtifactUrl(sharedToken)), [sharedToken]);
  const reduceMotion = Boolean(useReducedMotion());
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  /** The page last jumped to: at the end of a section it may be too short to reach the reading line. */
  const aimed = useRef<string | null>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fullscreen = useNoteFullscreen();
  const { study, edited, openers, onStudyEdit, closeStudy } = useArtifactStudy(sections, fullscreen);

  const index = Math.max(0, sections.findIndex((row) => row.id === sectionId));
  const section = sections[index] as ReaderSection | undefined;
  const next = sections[index + 1] as ReaderSection | undefined;
  const active = section?.pages.find((page) => page.id === activeId) ?? section?.pages[0];

  useEffect(() => {
    if (active && !visitor) rememberLastPage(note.id, active.id);
  }, [note.id, active, visitor]);

  /** Opens a page wherever it is, and scrolls to it once its section is drawn. */
  const openPage = useCallback(
    (inSection: string, pageId: string, smooth = true) => {
      setSectionId(inSection);
      setActiveId(pageId);
      setQuery("");
      aimed.current = pageId;
      window.history.replaceState(null, "", `#${pageAnchor(pageId)}`);
      window.setTimeout(() => {
        const target = document.getElementById(pageAnchor(pageId));
        if (target) smoothScrollTo(target, { offset: landingOffset(), reduceMotion: reduceMotion || !smooth });
      }, 60);
    },
    [reduceMotion],
  );

  const openSection = useCallback((id: string, toTop = false) => {
    setSectionId(id);
    setActiveId(null);
    setQuery("");
    aimed.current = null;
    window.history.replaceState(null, "", `#${sectionAnchor(id)}`);
    if (toTop) window.setTimeout(() => window.scrollTo({ top: (bookRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY - landingOffset() - 48 }), 60);
  }, []);

  // Links from the list, Ask and "Continue reading" name a page or section in the hash.
  useEffect(() => {
    const follow = () => {
      const [, kind, id] = /^#(page|section)-(.+)$/.exec(window.location.hash) ?? [];
      const home = sections.find((row) => (kind === "section" ? row.id === id : row.pages.some((page) => page.id === id)));
      if (!home) return;
      if (kind === "page") openPage(home.id, id, false);
      else openSection(home.id);
    };
    // Back out of an artifact also changes the hash; that must not move the page.
    const onHash = (event: HashChangeEvent) => {
      if (!event.oldURL.includes("#artifact-")) follow();
    };
    const first = window.requestAnimationFrame(follow);
    window.addEventListener("hashchange", onHash);
    return () => {
      window.cancelAnimationFrame(first);
      window.removeEventListener("hashchange", onHash);
    };
    // Only when another notebook opens: new props for this one must not scroll it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id]);

  // Which page is on screen: the last one whose top has crossed the reading line,
  // measured once per frame (an IntersectionObserver lags behind on long pages).
  useEffect(() => {
    const ids = section?.pages.map((page) => page.id) ?? [];
    if (ids.length === 0) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (isJumping()) return;
      let current = 0;
      ids.forEach((id, at) => {
        const el = document.getElementById(pageAnchor(id));
        if (el && el.getBoundingClientRect().top <= READING_LINE) current = at;
      });
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const target = aimed.current ? ids.indexOf(aimed.current) : -1;
      if (atEnd) current = target >= current ? target : ids.length - 1;
      setActiveId(ids[current]);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener(NOTE_SCROLL_END, onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener(NOTE_SCROLL_END, onScroll);
      cancelAnimationFrame(frame);
    };
  }, [section]);

  // Keep the highlighted page visible by scrolling only the list, never the page.
  useEffect(() => {
    const box = listRef.current;
    const item = box?.querySelector<HTMLElement>('[aria-current="location"]');
    if (!box || !item) return;
    const from = box.getBoundingClientRect();
    const at = item.getBoundingClientRect();
    if (at.top < from.top || at.bottom > from.bottom) box.scrollTo({ top: box.scrollTop + at.top - from.top - from.height / 3 });
  }, [active]);

  const q = query.trim().toLowerCase();
  const found = q
    ? sections.flatMap((row) => row.pages.filter((page) => page.title.toLowerCase().includes(q) || row.title.toLowerCase().includes(q)).map((page) => ({ page, section: row })))
    : (section?.pages.map((page) => ({ page, section })) ?? []);

  // Memoised: the active page changes while scrolling, and the sheet holds every editor.
  const sheet = useMemo(
    () =>
      section?.pages.map((page, at) => (
        <article key={page.id} id={pageAnchor(page.id)} aria-labelledby={`${pageAnchor(page.id)}-title`} className={cn("min-w-0", at > 0 && "mt-10 border-t border-border pt-9")}>
          <h2 id={`${pageAnchor(page.id)}-title`} className="mb-4 text-3xl leading-tight font-bold text-balance break-words text-text" style={{ fontFamily: "var(--font-heading)" }}>
            <PageTitle title={page.title} />
          </h2>
          <NoteViewer content={edited[page.id] ?? page.content} priority={at < 2} onOpenArtifact={openers[page.id]} />
        </article>
      )),
    [section, edited, openers],
  );

  return (
    <ArtifactUrlContext.Provider value={urlOf}>
      <div inert={study !== null} data-note-fullscreen={fullscreen.on ? "" : undefined} className="min-w-0">
        <header style={cover as CSSProperties} className="nt-cover flex flex-wrap items-center gap-3 rounded-2xl p-3.5 md:flex-nowrap md:gap-4 md:px-5 md:py-4">
          {visitor ? null : <Link href="/notes" aria-label="All notes" title="All notes" className="nt-icon" data-filled=""><ArrowLeft aria-hidden="true" /></Link>}
          <span aria-hidden="true" style={{ color: iconColor }} className="nt-tile">{icon}</span>
          <div className="min-w-0 flex-[1_1_9rem]">
            <h1 className="nt-name text-2xl leading-tight font-bold break-words md:text-3xl">{note.title}</h1>
            {note.description ? <p className="mt-0.5 line-clamp-2 text-base">{note.description}</p> : null}
          </div>
          {visitor ? <FullscreenButton fullscreen={fullscreen} /> : <NoteActions note={note} pageId={active?.id} fullscreen={fullscreen} shared={shareToken !== null} onShare={() => setSharing(true)} />}
        </header>

        {section ? (
          <>
            <SectionTabs sections={sections.map((row) => ({ id: row.id, title: row.title, pages: row.pages.length }))} currentId={section.id} onPick={(id) => openSection(id)} />
            <div ref={bookRef} className="nt-book">
              <section aria-label={section.title} className="nt-sheet max-md:order-last">
                {section.pages.length ? sheet : (
                  <p className="text-base text-text-muted">No pages in this section yet. {visitor ? null : <Link href={`/notes/${note.id}/edit#section-${section.id}`} className="nt-link">Add one</Link>}</p>
                )}
                {next ? (
                  <button type="button" onClick={() => openSection(next.id, true)} className="mt-11 flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl bg-primary-subtle px-5 py-4 text-left text-text transition-colors hover:bg-surface-3">
                    <span className="min-w-0">
                      <span className="block text-sm text-text-muted">Next section</span>
                      <span className="block truncate text-lg font-semibold">{next.title}</span>
                    </span>
                    <ArrowRight aria-hidden="true" className="size-5 shrink-0" />
                  </button>
                ) : (
                  <p className="mt-11 text-sm text-text-muted">End of {note.title}, updated {note.updatedLabel}</p>
                )}
              </section>

              <aside aria-label="Find a page" className="nt-rail">
                <div>
                  <label className="nt-find">
                    <Search aria-hidden="true" className="size-4 shrink-0" />
                    <span className="sr-only">Search this notebook</span>
                    <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search this notebook" />
                  </label>
                  <p className="mt-4 mb-1.5 text-sm break-words text-text-muted">{q ? "Matching pages" : `Pages in ${section.title}`}</p>
                  <div ref={listRef} className="wl-scroll min-h-0 overflow-y-auto max-md:max-h-60">
                    <ul className="flex flex-col gap-1">
                      {found.map(({ page, section: home }) => (
                        <li key={page.id}>
                          <button
                            type="button"
                            onClick={() => openPage(home.id, page.id)}
                            aria-current={!q && page === active ? "location" : undefined}
                            className="min-h-11 w-full cursor-pointer rounded-lg px-3 py-2 text-left text-base break-words text-text transition-colors hover:bg-[var(--c-bg)] aria-[current]:bg-primary-subtle aria-[current]:font-semibold"
                          >
                            <PageTitle title={page.title} />
                            {q ? <span className="block text-sm font-normal text-text-muted">{home.title}</span> : null}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {q && found.length === 0 ? <p role="status" className="px-3 text-base text-text-muted">No page matches. <button type="button" onClick={() => setQuery("")} className="nt-link">Clear search</button></p> : null}
                </div>
              </aside>
            </div>
          </>
        ) : (
          <p className="mt-5 rounded-2xl bg-surface px-6 py-14 text-center text-base text-text-muted">
            This notebook has no sections yet. {visitor ? null : <Link href={`/notes/${note.id}/edit`} className="nt-link">Add one</Link>}
          </p>
        )}
      </div>
      {study ? (
        <ArtifactStudy
          noteId={note.id}
          page={{ ...study.page, content: edited[study.page.id] ?? study.page.content }}
          artifact={study.artifact}
          fullscreen={fullscreen}
          readOnly={visitor}
          onEdit={onStudyEdit}
          onClose={closeStudy}
        />
      ) : null}
      {sharing ? <ShareDialog note={note} token={shareToken} onChange={setShareToken} onClose={() => setSharing(false)} /> : null}
    </ArtifactUrlContext.Provider>
  );
}

type Study = { page: ReaderPage; artifact: ArtifactAttrs; opener: HTMLElement | null; wasFullscreen: boolean };

/**
 * Which artifact is open beside its notes. Opening adds a history entry, so the
 * phone's back gesture (and the browser's Back) closes the artifact instead of
 * leaving the notebook; every way out goes through that one `popstate`.
 */
function useArtifactStudy(sections: ReaderSection[], fullscreen: { on: boolean; toggle: () => void }) {
  const [study, setStudy] = useState<Study | null>(null);
  /** Pages whose notes changed while studying, shown here before the server's copy arrives. */
  const [edited, setEdited] = useState<Record<string, JSONContent>>({});
  const latest = useRef<JSONContent | null>(null);
  const screen = useRef(fullscreen);
  useEffect(() => {
    screen.current = fullscreen;
  }, [fullscreen]);

  const openers = useMemo(() => {
    const open = (page: ReaderPage) => (artifact: ArtifactAttrs, options: { fullscreen: boolean }) => {
      latest.current = null;
      window.history.pushState(null, "", `#artifact-${artifact.artifactId}`);
      setStudy({ page, artifact, opener: document.activeElement as HTMLElement | null, wasFullscreen: screen.current.on });
      if (options.fullscreen && !screen.current.on) screen.current.toggle();
    };
    return Object.fromEntries(sections.flatMap((section) => section.pages.map((page) => [page.id, open(page)])));
  }, [sections]);

  useEffect(() => {
    if (!study) return;
    const onPopState = () => {
      const content = latest.current;
      if (content) setEdited((pages) => ({ ...pages, [study.page.id]: content }));
      if (screen.current.on && !study.wasFullscreen) screen.current.toggle();
      setStudy(null);
      // Once the reader is no longer inert. Edited notes redraw the page, card included.
      window.setTimeout(() => {
        const card = study.opener?.isConnected
          ? study.opener
          : document.getElementById(pageAnchor(study.page.id))?.querySelector<HTMLElement>(`[data-artifact-open="${CSS.escape(study.artifact.artifactId)}"]`);
        card?.focus({ preventScroll: true });
      }, 100);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [study]);

  const onStudyEdit = useCallback((content: JSONContent) => {
    latest.current = content;
  }, []);
  const closeStudy = useCallback(() => window.history.back(), []);

  return { study, edited, openers, onStudyEdit, closeStudy };
}

/**
 * Full-screen reading: `data-note-fullscreen` on the reader hides the app's
 * sidebar, top bar and tab bar (globals.css), and the browser's own full screen
 * is requested on top where it exists (not on iPhone Safari — the CSS half
 * still works there). Leaving browser full screen, Esc, or leaving the page
 * all end it.
 */
function useNoteFullscreen() {
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (!on) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.fullscreenElement) setOn(false);
    };
    // Esc in browser full screen is eaten by the browser; this is how we hear it.
    const onChange = () => {
      if (!document.fullscreenElement) setOn(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [on]);

  const toggle = useCallback(() => {
    if (on) {
      setOn(false);
      return;
    }
    setOn(true);
    // Best effort: refused or unsupported still leaves the in-app full screen.
    void document.documentElement.requestFullscreen?.().catch(() => {});
  }, [on]);

  return { on, toggle };
}

function FullscreenButton({ fullscreen }: { fullscreen: { on: boolean; toggle: () => void } }) {
  return (
    <button type="button" onClick={fullscreen.toggle} aria-pressed={fullscreen.on} aria-label={fullscreen.on ? "Exit full screen" : "Full screen"} title={fullscreen.on ? "Exit full screen (Esc)" : "Full screen"} className="nt-icon">
      {fullscreen.on ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
    </button>
  );
}

function NoteActions({ note, pageId, fullscreen, shared, onShare }: { note: { id: string; title: string; favorite: boolean }; pageId?: string; fullscreen: { on: boolean; toggle: () => void }; shared: boolean; onShare: () => void }) {
  const [confirmTrash, setConfirmTrash] = useState(false);
  const trashForm = useRef<HTMLFormElement>(null);
  return (
    <div className="flex items-center gap-1 max-md:w-full">
      {/* Forms, not links: favouriting and trashing are writes. */}
      <form action={toggleNoteFavorite}>
        <input type="hidden" name="id" value={note.id} />
        <button type="submit" className="nt-icon" aria-pressed={note.favorite} aria-label="Star this notebook" title={note.favorite ? "Starred" : "Star"}>
          <Star aria-hidden="true" className={cn(note.favorite && "fill-current")} />
        </button>
      </form>
      <FullscreenButton fullscreen={fullscreen} />
      <form ref={trashForm} action={deleteNote}>
        <input type="hidden" name="id" value={note.id} />
        <button type="button" onClick={() => setConfirmTrash(true)} aria-label={`Move ${note.title} to trash`} title="Move to trash" className="nt-icon">
          <Trash2 aria-hidden="true" />
        </button>
      </form>
      <button type="button" onClick={onShare} aria-label={shared ? "Share, this notebook is public" : "Share this notebook"} className="nt-btn ml-1.5 max-md:ml-auto" data-tone="tint">
        {shared ? <Globe aria-hidden="true" /> : <Share2 aria-hidden="true" />} <span className="max-xs:sr-only">{shared ? "Public" : "Share"}</span>
      </button>
      {/* Opens the editor on the page being read. */}
      <Link href={`/notes/${note.id}/edit${pageId ? `#page-${pageId}` : ""}`} className="nt-btn ml-1" data-tone="white">
        <Pencil aria-hidden="true" /> <span className="max-md:sr-only">Edit</span>
      </Link>
      <ConfirmationDialog
        open={confirmTrash}
        title={`Move “${note.title}” to trash?`}
        description="It leaves your notes list. There is no trash view in the app yet to restore it from."
        confirmLabel="Move to trash"
        destructive
        onCancel={() => setConfirmTrash(false)}
        onConfirm={() => {
          setConfirmTrash(false);
          trashForm.current?.requestSubmit();
        }}
      />
    </div>
  );
}
