"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef } from "react";

export type SectionTab = { id: string; title: string; pages: number; /** something in it needs fixing before it saves */ flagged?: boolean };

/** A notebook's sections as tabs on the white book, shared by reading and editing. */
export function SectionTabs({ sections, currentId, onPick, onAdd }: { sections: SectionTab[]; currentId?: string; onPick: (id: string) => void; onAdd?: () => void }) {
  const strip = useRef<HTMLElement>(null);

  // A long notebook's tabs run past the edge: keep the open one in sight, moving only the strip.
  useEffect(() => {
    const box = strip.current;
    const tab = box?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!box || !tab) return;
    const left = tab.offsetLeft - box.offsetLeft;
    if (left < box.scrollLeft || left + tab.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollTo({ left: left - 48 });
  }, [currentId, sections.length]);

  return (
    <nav ref={strip} aria-label="Sections" className="nt-tabs">
      {sections.map((section) => (
        <button key={section.id} type="button" className="nt-tab" aria-current={section.id === currentId ? "true" : undefined} onClick={() => onPick(section.id)}>
          <span className="truncate">{section.title.trim() || "Untitled section"}</span>
          {section.flagged ? (
            <span className="text-sm font-semibold text-danger">Fix</span>
          ) : (
            <span className="text-sm font-normal" aria-label={`${section.pages} ${section.pages === 1 ? "page" : "pages"}`}>{section.pages}</span>
          )}
        </button>
      ))}
      {onAdd ? (
        <button type="button" className="nt-tab" data-add="" onClick={onAdd}>
          <Plus aria-hidden="true" className="size-4" /> Section
        </button>
      ) : null}
    </nav>
  );
}
