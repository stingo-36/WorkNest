import "server-only";

import type { JSONContent } from "@tiptap/core";

import { addNoteArtifact } from "@/lib/note-artifact-store";
import { ARTIFACT_NODE } from "@/lib/note-artifacts";
import { addNotePage, createNote, getNote, listNotebookOutline, updateNotePageContent } from "@/lib/note-store";
import { type ActionResult, fail, ok, parseOrFail } from "@/lib/result";
import { type ArtifactDestination, noteArtifactSchema } from "@/lib/validation";

/**
 * Saving an artifact to a notebook page for Claude. Failures are written for
 * Claude to read: each says what it can do or ask next.
 */

const key = (title: string) => title.trim().replace(/\s+/g, " ").toLowerCase();

/** The one item an id or title means; several with the same title can't be told apart. */
export function pick<T extends { id: string; title: string }>(items: T[], wanted: string, what: string): ActionResult<T | null> {
  const byId = items.find((item) => item.id === wanted);
  if (byId) return ok(byId);
  const matches = items.filter((item) => key(item.title) === key(wanted));
  if (matches.length > 1) {
    return fail("CONFLICT", `There are ${matches.length} ${what}s called "${wanted}". Ask the user which one, then pass its id: ${matches.map((item) => item.id).join(", ")}.`);
  }
  return ok(matches[0] ?? null);
}

export const titles = (items: Array<{ title: string }>) => items.map((item) => `"${item.title}"`).join(", ");

type Plan = {
  noteId: string | null;
  sectionId: string | null;
  /** The page whose artifact is swapped, or null for a new page. */
  page: { id: string; content: unknown } | null;
  pageTitle: string;
};

/** Works out where `to` points without changing anything, so a problem shows before a file is sent. */
export async function planArtifactSave(userId: string, to: ArtifactDestination): Promise<ActionResult<Plan>> {
  const pageTitle = to.page_title ?? to.title;
  const notebooks = await listNotebookOutline(userId);

  const notebook = pick(notebooks, to.notebook, "notebook");
  if (!notebook.ok) return notebook;
  if (!notebook.data) {
    if (to.create_missing) return ok({ noteId: null, sectionId: null, page: null, pageTitle });
    return fail("NOT_FOUND", `There is no notebook called "${to.notebook}". ${notebooks.length ? `The notebooks are: ${titles(notebooks)}.` : "There are no notebooks yet."} Ask the user which to use, or whether to create it (create_missing).`);
  }

  const section = pick(notebook.data.sections, to.section, "section");
  if (!section.ok) return section;
  const noteId = notebook.data.id;
  if (!section.data) {
    if (to.create_missing) return ok({ noteId, sectionId: null, page: null, pageTitle });
    return fail("NOT_FOUND", `"${notebook.data.title}" has no section called "${to.section}". ${notebook.data.sections.length ? `Its sections are: ${titles(notebook.data.sections)}.` : "It has no sections yet."} Ask the user which to use, or whether to create it (create_missing).`);
  }

  const sectionId = section.data.id;
  const existing = (await getNote(userId, noteId))?.sections.find((s) => s.id === sectionId)?.pages.filter((page) => key(page.title) === key(pageTitle)) ?? [];
  if (existing.length === 0) return ok({ noteId, sectionId, page: null, pageTitle });
  if (!to.replace) {
    return fail("CONFLICT", `"${section.data.title}" already has a page called "${pageTitle}". Ask the user: update the artifact on that page (replace), or save under another page title (page_title)?`);
  }
  if (existing.length > 1) return fail("CONFLICT", `"${section.data.title}" has ${existing.length} pages called "${pageTitle}", so it isn't clear which to update. Ask the user to rename one, or save under another page title.`);
  const page = existing[0];
  if (swapArtifact(page.content, { artifactId: "", title: to.title, size: 0 }) === null) {
    return fail("CONFLICT", `"${pageTitle}" holds several artifacts and none is called "${to.title}". Ask the user which one to update, and pass its title.`);
  }
  return ok({ noteId, sectionId, page, pageTitle });
}

/**
 * The page with its artifact swapped: the one with the same title, or the only
 * one. A page without any gets it at the top. Null when it isn't clear which.
 */
function swapArtifact(content: unknown, attrs: { artifactId: string; title: string; size: number }): JSONContent | null {
  const node: JSONContent = { type: ARTIFACT_NODE, attrs };
  const blocks = (content as JSONContent | null)?.content ?? [];
  const artifacts = blocks.filter((block) => block.type === ARTIFACT_NODE);
  const old = artifacts.find((block) => key(String(block.attrs?.title ?? "")) === key(attrs.title)) ?? (artifacts.length === 1 ? artifacts[0] : null);
  if (artifacts.length > 1 && !old) return null;
  return { type: "doc", content: old ? blocks.map((block) => (block === old ? node : block)) : [node, ...blocks] };
}

/** Saves the HTML and puts it on its page. */
export async function saveArtifactPage(userId: string, to: ArtifactDestination, html: string): Promise<ActionResult<{ noteId: string; pageId: string | null; replaced: boolean; created: "notebook" | "section" | null }>> {
  // Postgres text can't hold NUL bytes; HTML never needs them.
  const parsed = parseOrFail(noteArtifactSchema, { title: to.title, html: html.replaceAll("\0", "") });
  if (!parsed.ok) return parsed;
  const plan = await planArtifactSave(userId, to);
  if (!plan.ok) return plan;
  const { noteId, sectionId, page, pageTitle } = plan.data;

  // First, on its own: a file whose page then fails to save is cleaned up like any unused one.
  const artifact = await addNoteArtifact(userId, parsed.data);
  const attrs = { artifactId: artifact.id, title: artifact.title, size: artifact.size };
  const content: JSONContent = { type: "doc", content: [{ type: ARTIFACT_NODE, attrs }, { type: "paragraph" }] };

  if (!noteId) {
    const created = await createNote(userId, { title: to.notebook, sections: [{ title: to.section, order: 0, pages: [{ title: pageTitle, content, order: 0 }] }] });
    return ok({ noteId: created, pageId: null, replaced: false, created: "notebook" });
  }
  if (page) {
    const next = swapArtifact(page.content, attrs);
    if (!next || !(await updateNotePageContent(userId, noteId, page.id, next))) return fail("NOT_FOUND", "That page was just removed. Try again.");
    return ok({ noteId, pageId: page.id, replaced: true, created: null });
  }
  const pageId = await addNotePage(userId, noteId, sectionId ? { id: sectionId } : { title: to.section }, { title: pageTitle, content });
  if (!pageId) return fail("NOT_FOUND", "That section was just removed. Try again.");
  return ok({ noteId, pageId, replaced: false, created: sectionId ? null : "section" });
}
