"use client";

import { Check, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { linkStudyChapter } from "@/actions/study";
import { cn } from "@/components/cn";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";

import type { LinkChoice } from "./types";

const COPY = {
  page: { title: "Link a note page", empty: "No pages in your notebooks yet.", search: "Search pages and notebooks" },
  resource: { title: "Link a resource", empty: "Your Resources library is empty.", search: "Search resources" },
} as const;

/** Pick one of your note pages or resources for a chapter. Ones already linked are left out. */
export function LinkPicker({
  chapter,
  kind,
  choices,
  linkedIds,
  onClose,
}: {
  chapter: { id: string; title: string };
  kind: "page" | "resource";
  choices: LinkChoice[];
  linkedIds: Set<string>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return choices
      .filter((c) => !linkedIds.has(c.id))
      .filter((c) => words.every((w) => `${c.title} ${c.where}`.toLowerCase().includes(w)))
      .slice(0, 60);
  }, [choices, linkedIds, query]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!picked) return setError(kind === "page" ? "Pick a page" : "Pick a resource");
    start(async () => {
      const result = await linkStudyChapter({ chapterId: chapter.id, kind, targetId: picked });
      if (!result.ok) return setError(result.error.message);
      toast.success(`Linked to “${chapter.title}”`);
      router.refresh();
      onClose();
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={COPY[kind].title}
      eyebrow={chapter.title}
      size="lg"
      sheetOnPhone
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="st-link" loading={pending} disabled={!picked}>Link</Button>
        </>
      }
    >
      <form id="st-link" onSubmit={submit} className="flex flex-col gap-4">
        <Input aria-label={COPY[kind].search} placeholder={COPY[kind].search} value={query} onChange={(e) => setQuery(e.target.value)} startIcon={<Search aria-hidden="true" />} autoFocus />
        {choices.length === 0 ? (
          <p className="text-text-muted">{COPY[kind].empty}</p>
        ) : shown.length === 0 ? (
          <p className="text-text-muted">Nothing matches “{query}”.</p>
        ) : (
          <fieldset>
            <legend className="sr-only">{COPY[kind].title}</legend>
            <ul className="st-choices">
              {shown.map((choice) => {
                const on = picked === choice.id;
                return (
                  <li key={choice.id}>
                    <label className={cn("st-choice", on && "is-on")}>
                      <input type="radio" name="st-link-target" value={choice.id} checked={on} onChange={() => { setPicked(choice.id); setError(undefined); }} className="sr-only" />
                      <span className="min-w-0">
                        <b>{choice.title}</b>
                        <span>{choice.where}</span>
                      </span>
                      {on ? <Check aria-hidden="true" /> : null}
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        )}
        <FormError>{error}</FormError>
      </form>
    </Modal>
  );
}
