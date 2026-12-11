"use client";

import type { JSONContent } from "@tiptap/core";
import { ArrowLeft, Maximize2, Minimize2, PanelRight } from "lucide-react";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { saveNotePage } from "@/actions/notes";
import { cn } from "@/components/cn";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { SaveStatusIndicator, SaveStatusProvider, useAutosave } from "@/components/work-log/save-status";
import { ARTIFACT_SANDBOX } from "@/lib/note-artifacts";

import { ArtifactUrlContext } from "./ArtifactBlock";
import type { ArtifactAttrs } from "./editor-extensions";
import { joinNotes, splitNotes } from "./page-notes";
import { RichTextEditor } from "./RichTextEditor";

type Page = { id: string; title: string; content: unknown };

/** Enough room for the artifact and the notes side by side (`md`). */
const isWide = () => window.matchMedia("(min-width: 48rem)").matches;

/**
 * An artifact running beside the notes of the page it sits on. Covers the
 * reader rather than replacing it, so closing lands exactly where you were. On
 * phones one of the two shows at a time; the artifact stays loaded behind the
 * notes, so a half-done quiz is still there when you switch back.
 */
export function ArtifactStudy({
  noteId,
  page,
  artifact,
  fullscreen,
  readOnly = false,
  onEdit,
  onClose,
}: {
  noteId: string;
  page: Page;
  artifact: ArtifactAttrs;
  fullscreen: { on: boolean; toggle: () => void };
  /** Opened through a public link: the artifact alone, no notes to write. */
  readOnly?: boolean;
  /** The page's new content, on every edit (for the reader behind to show on return). */
  onEdit: (content: JSONContent) => void;
  onClose: () => void;
}) {
  const [notesBeside, setNotesBeside] = useState(isWide);
  // Full screen starts with the artifact alone; leaving it brings the notes back.
  const [notesInFull, setNotesInFull] = useState(false);
  const urlOf = useContext(ArtifactUrlContext);
  const notesOpen = !readOnly && (fullscreen.on ? notesInFull : notesBeside);
  const toggleNotes = () => (fullscreen.on ? setNotesInFull : setNotesBeside)((open) => !open);

  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus();
    // The reader behind shouldn't scroll. On <body>, not <html>: <body> already clips
    // sideways, so hiding <html>'s overflow makes it a scroll box of its own and the
    // sticky header and sidebar slide away with the page.
    const body = document.body.style;
    const gutter = document.documentElement.style;
    body.overflow = "hidden";
    gutter.scrollbarGutter = "stable";
    return () => {
      body.overflow = "";
      gutter.scrollbarGutter = "";
    };
  }, []);

  return createPortal(
    <section
      aria-label={`${artifact.title}, artifact`}
      className={cn(
        "fixed right-0 flex flex-col gap-3 bg-[var(--c-wl-page)] px-3 pb-3 md:px-6 md:pb-5",
        fullscreen.on
          ? "inset-0 z-50"
          : readOnly
            ? "top-[var(--dock-clearance)] bottom-0 left-0 z-20"
            : "top-[var(--dock-clearance)] bottom-[calc(4.25rem+env(safe-area-inset-bottom))] left-0 z-20 lg:bottom-0 lg:left-[15.5rem]",
      )}
    >
      <header className="flex min-h-14 items-center gap-2 md:gap-3">
        <Button ref={back} size="sm" variant="secondary" onClick={onClose} aria-label="Back to notebook">
          <ArrowLeft aria-hidden="true" /> <span className="max-md:hidden">Notebook</span>
        </Button>
        <h2 className="min-w-0 flex-1 truncate text-md font-semibold text-text">{artifact.title}</h2>
        {readOnly ? null : (
          <Button size="sm" variant={notesOpen ? "subtle" : "secondary"} onClick={toggleNotes} aria-pressed={notesOpen}>
            <PanelRight aria-hidden="true" /> My notes
          </Button>
        )}
        <Button
          size="sm"
          variant="secondary"
          onClick={fullscreen.toggle}
          aria-pressed={fullscreen.on}
          aria-label={fullscreen.on ? "Exit full screen" : "Full screen"}
          title={fullscreen.on ? "Exit full screen (Esc)" : undefined}
        >
          {fullscreen.on ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
          <span className="max-md:hidden">{fullscreen.on ? "Exit full screen" : "Full screen"}</span>
        </Button>
      </header>

      <div className={cn("grid min-h-0 flex-1 gap-4", notesOpen && "md:grid-cols-[minmax(0,1fr)_17.5rem] xl:grid-cols-[minmax(0,1fr)_21rem]")}>
        <div className={cn("min-h-0 overflow-hidden rounded-2xl border border-border bg-surface", notesOpen && "max-md:hidden")}>
          <iframe
            src={urlOf(artifact.artifactId)}
            title={artifact.title}
            sandbox={ARTIFACT_SANDBOX}
            allow="fullscreen; clipboard-write"
            className="block size-full border-0"
          />
        </div>
        {readOnly ? null : (
          <div className={cn("min-h-0", !notesOpen && "hidden")}>
            <SaveStatusProvider>
              <PageNotes noteId={noteId} page={page} onEdit={onEdit} />
            </SaveStatusProvider>
          </div>
        )}
      </div>
    </section>,
    // Inside .app-shell for the workspace palette, outside the page's entrance
    // animation: a transform there would pin this to the page, not the screen.
    document.querySelector(".app-shell") ?? document.body,
  );
}

/** The page's own text, saved as you type. */
function PageNotes({ noteId, page, onEdit }: { noteId: string; page: Page; onEdit: (content: JSONContent) => void }) {
  // Only what the page held when it was opened; from then on this is the copy that counts.
  const [{ notes: initial, artifacts }] = useState(() => splitNotes(page.content));
  const [notes, setNotes] = useState<JSONContent>(initial);
  /** Content not yet saved with a refresh of the notebook behind. */
  const unsettled = useRef<JSONContent | null>(null);

  const save = useCallback(
    async (next: JSONContent) => {
      const result = await saveNotePage({ noteId, pageId: page.id, content: joinNotes(next, artifacts), live: true });
      return result.ok ? ({ ok: true } as const) : { ok: false as const, message: result.error.message };
    },
    [noteId, page.id, artifacts],
  );
  useAutosave({ id: page.id, value: notes, initial, save });

  // Leaving (Back, or any link) saves once more, now refreshing the notebook.
  useEffect(
    () => () => {
      const content = unsettled.current;
      if (!content) return;
      unsettled.current = null;
      saveNotePage({ noteId, pageId: page.id, content }).then(
        (result) => { if (!result.ok) toast.error(`Your notes weren't saved. ${result.error.message}`); },
        () => toast.error("Your notes weren't saved. Couldn't reach the server."),
      );
    },
    [noteId, page.id],
  );

  return (
    <section aria-label="My notes" className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-x-3 border-b border-border px-4 py-2.5">
        <h3 className="text-base font-semibold text-text">My notes</h3>
        <SaveStatusIndicator />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <RichTextEditor
          compact
          label={`Notes for ${page.title}`}
          value={notes}
          placeholder="Write while you study…"
          onChange={(json) => {
            const next = json as JSONContent;
            setNotes(next);
            unsettled.current = joinNotes(next, artifacts);
            onEdit(unsettled.current);
          }}
          className="rounded-none border-0"
        />
      </div>
    </section>
  );
}
