import "server-only";

import { generateJSON } from "@tiptap/html/server";
import { marked } from "marked";

import { buildNoteExtensions } from "@/components/notes/editor-extensions";
import { planArtifactSave } from "@/lib/claude-artifacts";
import { addNotePage, createNote } from "@/lib/note-store";
import { type ActionResult, fail, ok } from "@/lib/result";
import type { ArtifactDestination } from "@/lib/validation";

/** Markdown (or plain text, which is valid markdown) as the editor's own JSON, so the page stays editable. */
export function markdownToDoc(markdown: string) {
  return generateJSON(marked.parse(markdown.replaceAll("\0", ""), { async: false, gfm: true }), buildNoteExtensions());
}

/** Saves markdown as a normal editable note page. Never replaces: a page with that title is a conflict. */
export async function saveNotePage(userId: string, to: Omit<ArtifactDestination, "replace">, markdown: string): Promise<ActionResult<{ noteId: string; pageId: string | null; created: "notebook" | "section" | null }>> {
  const plan = await planArtifactSave(userId, { ...to, replace: false });
  if (!plan.ok) return plan;
  const { noteId, sectionId, pageTitle } = plan.data;
  const content = markdownToDoc(markdown);

  if (!noteId) {
    const created = await createNote(userId, { title: to.notebook, sections: [{ title: to.section, order: 0, pages: [{ title: pageTitle, content, order: 0 }] }] });
    return ok({ noteId: created, pageId: null, created: "notebook" });
  }
  const pageId = await addNotePage(userId, noteId, sectionId ? { id: sectionId } : { title: to.section }, { title: pageTitle, content });
  if (!pageId) return fail("NOT_FOUND", "That section was just removed. Try again.");
  return ok({ noteId, pageId, created: sectionId ? null : "section" });
}
