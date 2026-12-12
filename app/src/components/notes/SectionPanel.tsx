"use client";

import { Reorder, useDragControls } from "framer-motion";
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, Copy, Ellipsis, GripVertical, Plus, Trash2 } from "lucide-react";

import type { PageDraft, SectionDraft } from "@/components/notes/PageEditor";
import { Menu, MenuSeparator, menuItemClass } from "@/components/shell/menu";
import { cn } from "@/components/cn";
import { PageTitle } from "@/components/notes/PageTitle";

/**
 * Beside the page being written: its section's name and its pages in order. Pages
 * move by their handle or, on the open one, with the arrows (the keyboard's way).
 */
export function SectionPanel({
  section,
  index,
  total,
  currentPageId,
  titleErrors,
  flaggedPages,
  onRename,
  onMove,
  onDuplicate,
  onRemove,
  onPick,
  onReorder,
  onAddPage,
}: {
  section: SectionDraft;
  /** this section's place among `total` */
  index: number;
  total: number;
  currentPageId?: string;
  titleErrors?: string[];
  /** indexes of pages that need fixing before the notebook saves */
  flaggedPages: Set<number>;
  onRename: (title: string) => void;
  /** -1 moves the section one tab left, 1 one right */
  onMove: (by: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onPick: (pageId: string) => void;
  onReorder: (pages: PageDraft[]) => void;
  onAddPage: () => void;
}) {
  const shift = (from: number, to: number) => {
    const pages = [...section.pages];
    const [page] = pages.splice(from, 1);
    pages.splice(to, 0, page);
    onReorder(pages);
  };

  return (
    <>
      <label htmlFor="note-section-name" className="mb-1.5 block text-sm text-text-muted">Section name</label>
      <div className="flex items-center gap-1.5">
        <input
          id="note-section-name"
          value={section.title}
          onChange={(event) => onRename(event.target.value)}
          placeholder="Name this section"
          autoComplete="off"
          aria-invalid={titleErrors?.length ? true : undefined}
          aria-describedby={titleErrors?.length ? "note-section-error" : undefined}
          className="h-11 w-full min-w-0 rounded-lg border border-border-strong bg-surface px-3 text-base font-semibold text-text placeholder:font-normal placeholder:text-text-subtle aria-invalid:border-danger max-md:text-lg md:h-10"
        />
        <Menu
          label="Section options"
          className="shrink-0"
          trigger={(props) => (
            <button {...props} type="button" className="nt-icon" aria-label="Section options" title="Section options"><Ellipsis aria-hidden="true" /></button>
          )}
        >
          <button type="button" role="menuitem" disabled={index === 0} onClick={() => onMove(-1)} className={cn(menuItemClass, "disabled:pointer-events-none disabled:opacity-50")}><ArrowLeft aria-hidden="true" /> Move left</button>
          <button type="button" role="menuitem" disabled={index === total - 1} onClick={() => onMove(1)} className={cn(menuItemClass, "disabled:pointer-events-none disabled:opacity-50")}><ArrowRight aria-hidden="true" /> Move right</button>
          <button type="button" role="menuitem" onClick={onDuplicate} className={menuItemClass}><Copy aria-hidden="true" /> Duplicate section</button>
          <MenuSeparator />
          <button type="button" role="menuitem" disabled={total === 1} onClick={onRemove} title={total === 1 ? "A notebook keeps at least one section" : undefined} className={cn(menuItemClass, "text-danger hover:bg-danger-subtle hover:text-danger disabled:pointer-events-none disabled:opacity-50")}><Trash2 aria-hidden="true" /> Delete section</button>
        </Menu>
      </div>
      {titleErrors?.length ? <p id="note-section-error" role="alert" className="mt-1.5 text-sm font-medium text-danger">{titleErrors[0]}</p> : null}

      <p className="mt-4 mb-1.5 text-sm text-text-muted">Pages</p>
      <Reorder.Group as="ol" axis="y" layoutScroll values={section.pages} onReorder={onReorder} className="wl-scroll flex min-h-0 flex-col gap-1 overflow-y-auto max-md:max-h-72">
        {section.pages.map((page, at) => (
          <PageRow
            key={page.id}
            page={page}
            current={page.id === currentPageId}
            flagged={flaggedPages.has(at)}
            onPick={() => onPick(page.id)}
            onUp={at > 0 ? () => shift(at, at - 1) : undefined}
            onDown={at < section.pages.length - 1 ? () => shift(at, at + 1) : undefined}
          />
        ))}
      </Reorder.Group>
      <button
        type="button"
        onClick={onAddPage}
        className="mt-2.5 flex min-h-11 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border-strong text-base font-semibold text-accent-text transition-colors hover:bg-primary-subtle"
      >
        <Plus aria-hidden="true" className="size-4" /> Add page
      </button>
    </>
  );
}

function PageRow({ page, current, flagged, onPick, onUp, onDown }: { page: PageDraft; current: boolean; flagged: boolean; onPick: () => void; onUp?: () => void; onDown?: () => void }) {
  const controls = useDragControls();
  const name = page.title.trim() || "Untitled page";
  const arrow = "grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-md text-text hover:bg-surface disabled:pointer-events-none disabled:opacity-35 md:h-9 md:w-7";
  return (
    <Reorder.Item as="li" value={page} dragListener={false} dragControls={controls} className={cn("flex shrink-0 items-center rounded-lg", current ? "bg-primary-subtle" : "bg-surface hover:bg-[var(--c-bg)]")}>
      {/* Pointer only: the arrows on the open page are the keyboard's way to move it. */}
      <span aria-hidden="true" title="Drag to reorder" onPointerDown={(event) => controls.start(event)} className="grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center text-text-muted active:cursor-grabbing md:w-7">
        <GripVertical className="size-4" />
      </span>
      <button type="button" onClick={onPick} aria-current={current ? "true" : undefined} className={cn("min-h-11 min-w-0 flex-1 cursor-pointer rounded-lg px-1 py-2 text-left text-base break-words", current && "font-semibold", page.title.trim() ? "text-text" : "text-text-muted")}>
        <PageTitle title={name} />
        {flagged ? <span className="block text-sm font-semibold text-danger">Needs fixing</span> : null}
      </button>
      {current ? (
        <>
          <button type="button" aria-label={`Move ${name} up`} disabled={!onUp} onClick={onUp} className={arrow}><ChevronUp aria-hidden="true" className="size-4" /></button>
          <button type="button" aria-label={`Move ${name} down`} disabled={!onDown} onClick={onDown} className={arrow}><ChevronDown aria-hidden="true" className="size-4" /></button>
        </>
      ) : null}
    </Reorder.Item>
  );
}
