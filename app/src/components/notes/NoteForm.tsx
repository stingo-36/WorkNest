"use client";

import { FileText, Loader2, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";

import type { NoteFormState } from "@/actions/notes";
import { cn } from "@/components/cn";
import { EMPTY_NOTE_DOC } from "@/components/notes/editor-extensions";
import { NoteIconPicker } from "@/components/notes/NoteIconPicker";
import { PageEditor, pageTitleId, type PageDraft, type SectionDraft } from "@/components/notes/PageEditor";
import { SectionPanel } from "@/components/notes/SectionPanel";
import { SectionTabs } from "@/components/notes/SectionTabs";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { toast } from "@/components/ui/toast";
import { isLightColor, noteAccent, noteCover } from "@/lib/note-colors";
import type { NoteIconRef } from "@/lib/note-icons";
import { noteSchema, type NoteDetail, type NoteInput } from "@/lib/notes";

const initialState: NoteFormState = {};

/** Everything the editor needs from a saved note. */
export type NoteFormDefaults = Pick<
  NoteDetail,
  "id" | "title" | "description" | "iconName" | "iconLibrary" | "sections"
> & {
  /** When this was read, so saving keeps pages added since (by Claude). */
  openedAt: string;
};

/**
 * Ids for rows added at runtime. New ids never match a row in the database, so
 * `updateNote` treats them as inserts — which is exactly what they are.
 */
const newId = () => crypto.randomUUID();

const emptyPage = (id: string): PageDraft => ({
  id,
  title: "",
  content: EMPTY_NOTE_DOC,
});

/**
 * The starting tree: one section, one page. Ids are derived from `useId` rather
 * than `crypto.randomUUID` so the server and client render the same hidden
 * payload — a random id here is a hydration mismatch.
 */
function seedSections(base: string): SectionDraft[] {
  return [{ id: `${base}s`, title: "", pages: [emptyPage(`${base}p`)] }];
}

function fromDefaults(defaults: NoteFormDefaults): SectionDraft[] {
  return defaults.sections.map((section) => ({
    id: section.id,
    title: section.title,
    pages: section.pages.map((page) => ({
      id: page.id,
      title: page.title,
      content: page.content,
    })),
  }));
}

/** `sections.2.pages.0.title` → [2, 0]; the page is missing for a section's own error. */
function errorPlace(key: string): { section: number; page?: number } | null {
  const match = /^sections\.(\d+)(?:\.pages\.(\d+))?/.exec(key);
  return match ? { section: Number(match[1]), page: match[2] === undefined ? undefined : Number(match[2]) } : null;
}

/**
 * Writing a notebook (2026-12-10): the bar in its language's colour holds the icon,
 * title and description; sections are tabs; one page is open at a time on the white
 * sheet, with its section's pages beside it. Nothing is stored until Save, which
 * posts the whole notebook.
 */
export function NoteForm({
  action,
  defaults,
  heading,
}: {
  action: (prev: NoteFormState, formData: FormData) => Promise<NoteFormState>;
  defaults?: NoteFormDefaults;
  /** The page's name for screen readers; the title field is what you see. */
  heading: string;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  const base = useId();
  const router = useRouter();

  const [title, setTitle] = useState(defaults?.title ?? "");
  const [description, setDescription] = useState(defaults?.description ?? "");
  const [icon, setIcon] = useState<NoteIconRef | null>(
    defaults?.iconName && defaults?.iconLibrary
      ? { library: defaults.iconLibrary, name: defaults.iconName }
      : null,
  );
  const [sections, setSections] = useState<SectionDraft[]>(() =>
    defaults && defaults.sections.length > 0
      ? fromDefaults(defaults)
      : seedSections(base),
  );

  // What is open. Looked up rather than trusted, so whatever a delete or an undo
  // does, there is always a section and (when it has one) a page on screen.
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [openPage, setOpenPage] = useState<string | null>(null);
  const sectionIndex = Math.max(0, sections.findIndex((row) => row.id === openSection));
  const section = sections[sectionIndex];
  const page = section.pages.find((row) => row.id === openPage) ?? section.pages[0];

  // Pages opened so far keep their editor, hidden, so going back to one finds its
  // undo history and caret. The rest never mount: a notebook can hold 200 pages.
  const [opened, setOpened] = useState<string[]>([]);
  if (page && !opened.includes(page.id)) setOpened([...opened, page.id]);

  /**
   * Client validation runs the very same Zod schema as the action, so its
   * error keys already line up with `state.errors`. When it has an opinion it
   * is the fresher one, so it wins outright rather than merging.
   */
  const [clientErrors, setClientErrors] = useState<Record<
    string,
    string[]
  > | null>(null);

  const payload: NoteInput = useMemo(
    () => ({
      title,
      description,
      iconName: icon?.name ?? "",
      iconLibrary: icon
        ? (icon.library as NoteInput["iconLibrary"])
        : undefined,
      // order is never stored on the draft — array position is the truth
      sections: sections.map((section, sectionIndex) => ({
        id: section.id,
        title: section.title,
        order: sectionIndex,
        pages: section.pages.map((page, pageIndex) => ({
          id: page.id,
          title: page.title,
          content: page.content,
          order: pageIndex,
        })),
      })),
    }),
    [title, description, icon, sections],
  );

  const serialised = useMemo(() => JSON.stringify(payload), [payload]);
  // the payload as it stood when the editor opened, for the dirty indicator
  const [pristine] = useState(serialised);
  const dirty = serialised !== pristine;

  const errors = clientErrors ?? state.errors;
  const message = clientErrors
    ? "Not saved yet. Fix what is marked, then save again."
    : state.message;
  const places = Object.keys(errors ?? {}).flatMap((key) => errorPlace(key) ?? []);

  useEffect(() => {
    if (!dirty || isPending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, isPending]);

  const formRef = useRef<HTMLFormElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);

  // ⌘S / Ctrl+S saves.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "s" || !(event.metaKey || event.ctrlKey) || event.altKey) return;
      event.preventDefault();
      formRef.current?.requestSubmit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Once the bar has scrolled away, the panel beside the page offers Save instead.
  const barRef = useRef<HTMLElement>(null);
  const [barGone, setBarGone] = useState(false);
  useEffect(() => {
    if (!barRef.current) return;
    const observer = new IntersectionObserver(([entry]) => setBarGone(!entry.isIntersecting));
    observer.observe(barRef.current);
    return () => observer.disconnect();
  }, []);

  const show = (sectionId: string, pageId?: string) => {
    setOpenSection(sectionId);
    setOpenPage(pageId ?? null);
    // Deep in a long page, start the next one from its top.
    const top = bookRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) window.scrollBy({ top });
  };

  // "Edit" on the reading page names the page that was on screen.
  useEffect(() => {
    const [, kind, id] = /^#(page|section)-(.+)$/.exec(window.location.hash) ?? [];
    if (!id) return;
    const frame = window.requestAnimationFrame(() => {
      const home = defaults?.sections.find((row) => (kind === "section" ? row.id === id : row.pages.some((item) => item.id === id)));
      if (!home) return;
      setOpenSection(home.id);
      setOpenPage(kind === "page" ? id : null);
    });
    return () => window.cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const focusSoon = (elementId: string) => window.setTimeout(() => document.getElementById(elementId)?.focus(), 60);

  const updateSection = (id: string, next: Partial<SectionDraft>) =>
    setSections((rows) => rows.map((row) => (row.id === id ? { ...row, ...next } : row)));
  const updatePage = (id: string, next: Partial<PageDraft>) =>
    setSections((rows) => rows.map((row) => (row.pages.some((item) => item.id === id) ? { ...row, pages: row.pages.map((item) => (item.id === id ? { ...item, ...next } : item)) } : row)));

  /** Puts a page at a place, taking it out of wherever it is now. `fallback` brings back a deleted one. */
  const placePage = (pageId: string, sectionId: string, at: number, fallback?: PageDraft) => {
    setSections((rows) => {
      const moved = rows.flatMap((row) => row.pages).find((item) => item.id === pageId) ?? fallback;
      if (!moved) return rows;
      const target = rows.some((row) => row.id === sectionId) ? sectionId : rows[0].id;
      return rows.map((row) => {
        const pages = row.pages.filter((item) => item.id !== pageId);
        if (row.id === target) pages.splice(at, 0, moved);
        return pages.length === row.pages.length && row.id !== target ? row : { ...row, pages };
      });
    });
    show(sectionId, pageId);
  };

  const addSection = () => {
    const added: SectionDraft = { id: newId(), title: "", pages: [emptyPage(newId())] };
    setSections((rows) => [...rows, added]);
    show(added.id);
    focusSoon("note-section-name");
  };

  const addPage = () => {
    const added = emptyPage(newId());
    updateSection(section.id, { pages: [...section.pages, added] });
    show(section.id, added.id);
    focusSoon(pageTitleId(added.id));
  };

  const duplicatePage = (source: PageDraft) => {
    const copy = { ...source, id: newId(), title: source.title ? `${source.title} copy` : "" };
    updateSection(section.id, { pages: section.pages.toSpliced(section.pages.indexOf(source) + 1, 0, copy) });
    show(section.id, copy.id);
    toast.success("Page duplicated");
  };

  const removePage = (gone: PageDraft) => {
    const at = section.pages.indexOf(gone);
    const left = section.pages.filter((item) => item !== gone);
    updateSection(section.id, { pages: left });
    show(section.id, left[Math.max(0, at - 1)]?.id);
    toast(`${gone.title.trim() || "Page"} deleted`, {
      description: "It is gone for good once you save.",
      action: { label: "Undo", onClick: () => placePage(gone.id, section.id, at, gone) },
    });
  };

  const movePage = (moved: PageDraft, target: string) => {
    const at = section.pages.indexOf(moved);
    const to = sections.find((row) => row.id === target);
    if (!to || to === section) return;
    placePage(moved.id, target, to.pages.length);
    toast(`Moved to ${to.title.trim() || "Untitled section"}`, { action: { label: "Undo", onClick: () => placePage(moved.id, section.id, at) } });
  };

  const duplicateSection = () => {
    const copy: SectionDraft = {
      id: newId(),
      title: section.title ? `${section.title} copy` : "",
      pages: section.pages.map((item) => ({ ...item, id: newId() })),
    };
    setSections(sections.toSpliced(sectionIndex + 1, 0, copy));
    show(copy.id);
  };

  const moveSection = (by: -1 | 1) => {
    // Pinned by id first: with nothing picked yet, "open" means the first tab.
    setOpenSection(section.id);
    setSections(sections.toSpliced(sectionIndex, 1).toSpliced(sectionIndex + by, 0, section));
  };

  const [asking, setAsking] = useState<"section" | "leave" | null>(null);
  const back = defaults?.id ? `/notes/${defaults.id}${page ? `#page-${page.id}` : ""}` : "/notes";
  const leave = () => router.push(back);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const parsed = noteSchema.safeParse(payload);
    if (parsed.success) {
      setClientErrors(null);
      return;
    }

    event.preventDefault();
    const found: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form";
      found[key] = [...(found[key] ?? []), issue.message];
    }
    setClientErrors(found);

    // Go to the first thing to fix: the notebook's own fields, then section by section.
    const own = found.title ? "note-title" : found.description ? "note-description" : null;
    const first = Object.keys(found).map(errorPlace).find(Boolean);
    if (!own && first) {
      const home = sections[first.section];
      const bad = first.page === undefined ? undefined : home.pages[first.page];
      show(home.id, bad?.id);
      focusSoon(bad ? pageTitleId(bad.id) : "note-section-name");
    } else if (own) {
      focusSoon(own);
    }
  };

  const accent = noteAccent(icon?.name, defaults?.id ?? "");
  const saveLabel = isPending ? <><Loader2 aria-hidden="true" className="animate-spin" /> Saving</> : "Save";
  const status = dirty ? "Not saved yet" : defaults ? "All changes saved" : "";

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={handleSubmit}
      // Enter in a title must not save the whole notebook.
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
      }}
      data-note-edit=""
      className="min-w-0 [--note-bar-bottom:var(--dock-clearance)]"
    >
      <input type="hidden" name="notes" value={serialised} />
      {defaults?.id ? (
        <>
          <input type="hidden" name="id" value={defaults.id} />
          <input type="hidden" name="openedAt" value={defaults.openedAt} />
        </>
      ) : null}
      <h1 className="sr-only">{heading}</h1>

      <header ref={barRef} style={noteCover(accent) as CSSProperties} className="nt-cover relative z-30 flex items-center gap-3 rounded-2xl p-3.5 md:gap-4 md:px-5 md:py-4">
        <div style={{ color: isLightColor(accent) ? `color-mix(in srgb, ${accent} 65%, var(--c-text))` : accent }}>
          <NoteIconPicker
            value={icon}
            onChange={setIcon}
            label="Notebook icon"
            align="start"
            placeholder={<FileText aria-hidden="true" className="size-7" />}
            triggerClassName="size-11 cursor-pointer rounded-lg border-0 text-inherit hover:bg-primary-subtle hover:text-inherit md:size-14 md:rounded-xl"
            iconClassName="size-7 text-inherit"
          />
        </div>
        <div className="min-w-0 flex-1">
          <label htmlFor="note-title" className="sr-only">Notebook title</label>
          <input id="note-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Notebook title" autoComplete="off" aria-invalid={errors?.title ? true : undefined} aria-describedby={errors?.title ? "note-title-error" : undefined} className="nt-field nt-title min-h-11 font-bold tracking-[-0.015em] md:min-h-9" />
          {errors?.title ? <p id="note-title-error" role="alert" className="px-2 text-sm font-semibold">{errors.title[0]}</p> : null}
          <label htmlFor="note-description" className="sr-only">Description</label>
          <input id="note-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Add a description" autoComplete="off" aria-invalid={errors?.description ? true : undefined} aria-describedby={errors?.description ? "note-description-error" : undefined} className="nt-field min-h-11 md:min-h-7" />
          {errors?.description ? <p id="note-description-error" role="alert" className="px-2 text-sm font-semibold">{errors.description[0]}</p> : null}
        </div>
        <div className="hidden shrink-0 items-center gap-2 md:flex">
          <span role="status" className="mr-2 hidden text-sm lg:block">{status}</span>
          <button type="button" onClick={() => (dirty ? setAsking("leave") : leave())} className="nt-btn" data-tone="tint">Cancel</button>
          <button type="submit" disabled={isPending} className="nt-btn" data-tone="white">{saveLabel}</button>
        </div>
      </header>

      {message ? (
        <p role="alert" className="mt-4 rounded-lg bg-danger-subtle px-4 py-3 text-base text-danger">{message}</p>
      ) : null}

      <SectionTabs
        sections={sections.map((row, at) => ({ id: row.id, title: row.title, pages: row.pages.length, flagged: places.some((place) => place.section === at) }))}
        currentId={section.id}
        onPick={(id) => show(id)}
        onAdd={addSection}
      />

      <div ref={bookRef} className="nt-book scroll-mt-4">
        <section aria-label="Page editor" className="min-w-0 max-md:order-last">
          {opened.map((id) => {
            const home = sections.findIndex((row) => row.pages.some((item) => item.id === id));
            if (home < 0) return null;
            const at = sections[home].pages.findIndex((item) => item.id === id);
            const draft = sections[home].pages[at];
            return (
              <div key={id} hidden={id !== page?.id}>
                <PageEditor
                  page={draft}
                  sectionId={sections[home].id}
                  sections={sections}
                  removable={sections[home].pages.length > 1}
                  titleErrors={errors?.[`sections.${home}.pages.${at}.title`]}
                  contentErrors={errors?.[`sections.${home}.pages.${at}.content`]}
                  onChange={(next) => updatePage(id, next)}
                  onDuplicate={() => duplicatePage(draft)}
                  onRemove={() => removePage(draft)}
                  onMoveToSection={(target) => movePage(draft, target)}
                />
              </div>
            );
          })}
          {page ? null : (
            <div className="nt-sheet">
              <p className="mb-4 text-base text-text-muted">No pages in this section yet.</p>
              <button type="button" onClick={addPage} className="nt-btn"><Plus aria-hidden="true" /> Add page</button>
            </div>
          )}
        </section>

        <aside aria-label="Pages in this section" className="nt-rail">
          <div>
            <SectionPanel
              section={section}
              index={sectionIndex}
              total={sections.length}
              currentPageId={page?.id}
              titleErrors={errors?.[`sections.${sectionIndex}.title`]}
              flaggedPages={new Set(places.filter((place) => place.section === sectionIndex && place.page !== undefined).map((place) => place.page as number))}
              onRename={(name) => updateSection(section.id, { title: name })}
              onMove={moveSection}
              onDuplicate={duplicateSection}
              onRemove={() => setAsking("section")}
              onPick={(id) => show(section.id, id)}
              onReorder={(pages) => {
                setOpenPage(page?.id ?? null);
                updateSection(section.id, { pages });
              }}
              onAddPage={addPage}
            />
            <button type="submit" disabled={isPending} className={cn("nt-btn mt-3 w-full max-md:hidden", !(barGone && dirty) && "hidden")}>{saveLabel}</button>
          </div>
        </aside>
      </div>

      {/* Phones: Save stays under the thumb, where the tab bar usually is. */}
      <div className="sticky bottom-0 z-30 -mx-4 mt-4 flex items-center gap-2 bg-[var(--c-sidebar)] px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] text-sidebar-fg md:hidden">
        <span className="mr-auto text-sm text-sidebar-muted">{status}</span>
        <button type="button" onClick={() => (dirty ? setAsking("leave") : leave())} className="nt-btn" data-tone="bar">Cancel</button>
        <button type="submit" disabled={isPending} className="nt-btn">{saveLabel}</button>
      </div>

      <ConfirmationDialog
        open={asking === "section"}
        title={`Delete “${section.title.trim() || "Untitled section"}”?`}
        description={`This removes the section and its ${section.pages.length} ${section.pages.length === 1 ? "page" : "pages"} from the notebook when you save.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          setAsking(null);
          const left = sections.filter((row) => row !== section);
          setSections(left);
          show(left[Math.max(0, sectionIndex - 1)].id);
        }}
      />
      <ConfirmationDialog
        open={asking === "leave"}
        title="Leave without saving?"
        description="What you changed since opening this notebook will be lost."
        confirmLabel="Leave"
        cancelLabel="Keep editing"
        destructive
        onCancel={() => setAsking(null)}
        onConfirm={leave}
      />
    </form>
  );
}

export default NoteForm;
