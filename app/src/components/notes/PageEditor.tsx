"use client";

import { Copy, Ellipsis, Trash2 } from "lucide-react";
import { useId } from "react";

import { RichTextEditor } from "@/components/notes/RichTextEditor";
import { Menu, MenuSeparator, menuItemClass } from "@/components/shell/menu";
import { cn } from "@/components/cn";

/** One page as the editor holds it. `id` doubles as the React key. */
export type PageDraft = {
  /** A database id for a saved page, a fresh uuid for one just added. */
  id: string;
  title: string;
  /** TipTap JSON — opaque here, it belongs to the editor. */
  content: unknown;
};

/** One section as the editor holds it. */
export type SectionDraft = { id: string; title: string; pages: PageDraft[] };

export const pageTitleId = (pageId: string) => `note-title-${pageId}`;

/** The white sheet: the tools, the page's title and its text. */
export function PageEditor({
  page,
  sectionId,
  sections,
  removable,
  titleErrors,
  contentErrors,
  onChange,
  onDuplicate,
  onRemove,
  onMoveToSection,
}: {
  page: PageDraft;
  sectionId: string;
  /** every section in the notebook, for "Move to section" */
  sections: SectionDraft[];
  /** false for a section's last page */
  removable: boolean;
  titleErrors?: string[];
  contentErrors?: string[];
  onChange: (next: Partial<PageDraft>) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onMoveToSection: (sectionId: string) => void;
}) {
  const moveId = useId();
  const titleId = pageTitleId(page.id);

  return (
    <RichTextEditor
      value={page.content}
      onChange={(content) => onChange({ content })}
      label={`Text of ${page.title.trim() || "this page"}`}
      className="rounded-none border-0 md:rounded-tl-2xl"
      header={
        <>
          <div className="flex min-w-0 flex-wrap items-start gap-3 md:flex-nowrap">
            <label htmlFor={titleId} className="sr-only">Page title</label>
            <input
              id={titleId}
              value={page.title}
              onChange={(event) => onChange({ title: event.target.value })}
              placeholder="Page title"
              autoComplete="off"
              aria-invalid={titleErrors?.length ? true : undefined}
              aria-describedby={titleErrors?.length ? `${titleId}-error` : undefined}
              className="nt-title min-h-11 w-full min-w-0 flex-1 rounded-sm bg-transparent font-bold tracking-[-0.015em] text-text outline-none placeholder:text-text-subtle focus:shadow-[0_2px_0_var(--c-primary)] aria-invalid:shadow-[0_2px_0_var(--c-danger)] max-md:basis-full"
              style={{ fontFamily: "var(--font-heading)" }}
            />
            {/* Keyed by section so moving the page closes the menu. */}
            <Menu
              key={sectionId}
              label="Page options"
              className="shrink-0"
              align="end"
              trigger={(props) => (
                <button {...props} type="button" className="nt-btn" data-tone="quiet"><Ellipsis aria-hidden="true" /> Page options</button>
              )}
            >
              {sections.length > 1 ? (
                <>
                  {/* Picking from the list must not count as a click on a menu row. */}
                  <div className="px-2.5 pt-1.5 pb-2" onClick={(event) => event.stopPropagation()}>
                    <label htmlFor={moveId} className="mb-1.5 block text-sm text-text-muted">Move to section</label>
                    <select
                      id={moveId}
                      value={sectionId}
                      onChange={(event) => onMoveToSection(event.target.value)}
                      className="h-11 w-full max-w-60 cursor-pointer rounded-lg border border-border-strong bg-surface px-2.5 text-base text-text max-md:text-lg md:h-10"
                    >
                      {sections.map((section) => <option key={section.id} value={section.id}>{section.title.trim() || "Untitled section"}</option>)}
                    </select>
                  </div>
                  <MenuSeparator />
                </>
              ) : null}
              <button type="button" role="menuitem" onClick={onDuplicate} className={menuItemClass}><Copy aria-hidden="true" /> Duplicate page</button>
              <button type="button" role="menuitem" onClick={onRemove} disabled={!removable} title={removable ? undefined : "A section keeps at least one page"} className={cn(menuItemClass, "text-danger hover:bg-danger-subtle hover:text-danger disabled:pointer-events-none disabled:opacity-50")}>
                <Trash2 aria-hidden="true" /> Delete page
              </button>
            </Menu>
          </div>
          {titleErrors?.length ? <p id={`${titleId}-error`} role="alert" className="mt-1.5 text-sm font-medium text-danger">{titleErrors[0]}</p> : null}
          {contentErrors?.length ? <p role="alert" className="mt-1.5 text-sm font-medium text-danger">{contentErrors[0]}</p> : null}
        </>
      }
    />
  );
}
