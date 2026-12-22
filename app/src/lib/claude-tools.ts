import "server-only";

import { McpServer } from "@modelcontextprotocol/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { planArtifactSave, saveArtifactPage } from "@/lib/claude-artifacts";
import { saveNotePage } from "@/lib/claude-notes";
import { createStudySubjectForClaude } from "@/lib/claude-study";
import { MAX_READ_CHARS, readForClaude } from "@/lib/claude-read";
import { type ClaudeCaller, createUploadPass, UPLOAD_PASS_MINUTES } from "@/lib/claude-connection";
import { listNotebookOutline } from "@/lib/note-store";
import { type ArtifactDestination, artifactDestinationSchema, claudeStudySubjectSchema } from "@/lib/validation";

/**
 * What Claude can do in WorkNest, and all of it: see the names of notebooks and
 * sections, read a notebook's pages (read_note, added 2026-12-17 at the owner's
 * request), save a note or an artifact to a page, and make a Study timeline subject
 * from notebook pages (create_study_subject, 2026-12-21). Nothing here deletes or
 * edits what the user wrote.
 */

const text = (message: string, isError = false) => ({ content: [{ type: "text" as const, text: message }], ...(isError ? { isError } : {}) });

/** Saves, refreshes the open pages, and says where it went. Shared by the tool and the upload route. */
export async function saveForClaude(caller: ClaudeCaller, to: ArtifactDestination, html: string, origin: string) {
  const saved = await saveArtifactPage(caller.userId, to, html);
  if (!saved.ok) return { ok: false as const, message: Object.values(saved.error.fields ?? {})[0] ?? saved.error.message };
  const { noteId, pageId, replaced, created } = saved.data;
  revalidatePath("/notes");
  revalidatePath(`/notes/${noteId}`);
  const url = `${origin}/notes/${noteId}${pageId ? `#page-${pageId}` : ""}`;
  const where = created === "notebook" ? ` in a new notebook, "${to.notebook}"` : created === "section" ? ` in a new section, "${to.section}"` : "";
  return { ok: true as const, message: `${replaced ? "Updated" : "Saved"} "${to.title}" in WorkNest${where}: ${url}` };
}

/** Saves markdown as a note page, refreshes the open pages, and says where it went. */
async function saveNoteForClaude(caller: ClaudeCaller, to: Omit<ArtifactDestination, "replace">, markdown: string, origin: string) {
  const saved = await saveNotePage(caller.userId, to, markdown);
  if (!saved.ok) return text(Object.values(saved.error.fields ?? {})[0] ?? saved.error.message, true);
  const { noteId, pageId, created } = saved.data;
  revalidatePath("/notes");
  revalidatePath(`/notes/${noteId}`);
  const where = created === "notebook" ? ` in a new notebook, "${to.notebook}"` : created === "section" ? ` in a new section, "${to.section}"` : "";
  return text(`Saved note "${to.page_title ?? to.title}" in WorkNest${where}: ${origin}/notes/${noteId}${pageId ? `#page-${pageId}` : ""}`);
}

export function createClaudeServer(caller: ClaudeCaller, origin: string) {
  const server = new McpServer(
    { name: "worknest", title: "WorkNest", version: "1.0.0" },
    { instructions: "WorkNest is the user's personal workspace. Use it to keep notes and artifacts in their notebooks, when they ask to save one: markdown or plain text goes in with save_note (an editable page), and only a finished self-contained HTML page goes in with save_artifact. Notebooks hold sections, and sections hold pages; each artifact goes on its own page. To see what a page says, use read_note. To turn notes into a study plan, use create_study_subject: a subject on the Study timeline whose chapters link to note pages." },
  );

  server.registerTool(
    "list_notebooks",
    {
      title: "List notebooks",
      description: "The user's notebooks and the sections in each, by name. Use it to find where an artifact should go when the user hasn't said, then ask them.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const notebooks = await listNotebookOutline(caller.userId);
      return text(notebooks.length ? JSON.stringify(notebooks, null, 1) : "There are no notebooks yet. Ask the user what to call the first one and its section, then save with create_missing.");
    },
  );

  server.registerTool(
    "read_note",
    {
      title: "Read note",
      description:
        "Read what the user wrote in one of their notebooks, as Markdown. Give notebook alone for its sections and page titles; add section for every page in it, page for one page, or both. " +
        `Long reads stop at ${MAX_READ_CHARS.toLocaleString("en")} characters and say which pages were left out. HTML artifacts on a page show only as their title.`,
      inputSchema: z.object({
        notebook: z.string().trim().min(1).max(200).describe("The notebook's title or id."),
        section: z.string().trim().min(1).max(200).optional().describe("The section's title or id, inside that notebook."),
        page: z.string().trim().min(1).max(200).optional().describe("The page's title or id."),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (to) => {
      const read = await readForClaude(caller.userId, to, origin);
      return read.ok ? text(read.data) : text(read.error.message, true);
    },
  );

  server.registerTool(
    "save_artifact",
    {
      title: "Save artifact",
      description:
        "Save an artifact, a complete self-contained HTML page, to a page in one of the user's notebooks. " +
        "If the page is a file on disk, leave html out: the reply gives a command that sends the file exactly as it is, which is faster and safer than retyping it. " +
        "Pass html only when there is no file and no way to run a command.",
      inputSchema: artifactDestinationSchema.extend({
        html: z.string().optional().describe("The complete HTML, unchanged. Leave out when the page is a file on disk."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    async ({ html, ...to }) => {
      if (html !== undefined) {
        const saved = await saveForClaude(caller, to, html, origin);
        return text(saved.message, !saved.ok);
      }
      const plan = await planArtifactSave(caller.userId, to);
      if (!plan.ok) return text(plan.error.message, true);
      return text(
        `Nothing is saved yet. Run this within ${UPLOAD_PASS_MINUTES} minutes, with the real path in place of FILE (up to 4 MB). It prints the page's link:\n\n` +
          `curl -sS -X POST --data-binary @"FILE" -H "Content-Type: text/html" -H "Authorization: Bearer ${createUploadPass(caller, to)}" ${origin}/api/mcp/upload`,
      );
    },
  );

  server.registerTool(
    "save_note",
    {
      title: "Save note",
      description:
        "Save markdown or plain text as a normal, editable note page in one of the user's notebooks (headings, lists, tables, task lists and code blocks all work). " +
        "Use this for text, guides and notes. Use save_artifact only for a finished HTML page.",
      inputSchema: artifactDestinationSchema.omit({ title: true, replace: true }).extend({
        page_title: z.string().trim().min(1).max(200).describe("The new page's title."),
        markdown: z.string().min(1).describe("The note, as markdown or plain text, unchanged."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    async ({ markdown, ...to }) => saveNoteForClaude(caller, { ...to, title: to.page_title }, markdown, origin),
  );

  server.registerTool(
    "create_study_subject",
    {
      title: "Create study subject",
      description:
        "Make a new subject on the user's Study timeline (/study): chapters in study order, ending at an optional checkpoint such as an exam. " +
        "A chapter can link to note pages: give its notebook and a section (every page in it) or the pages. Use read_note first to see the sections and pages. " +
        "It always makes a new subject, so check with the user before making a second one with the same name. Every chapter starts not finished.",
      inputSchema: claudeStudySubjectSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (input) => {
      const made = await createStudySubjectForClaude(caller.userId, input);
      if (!made.ok) return text(made.error.message, true);
      revalidatePath("/study");
      const { id, chapters, links } = made.data;
      return text(`Made "${input.name}" on the Study timeline with ${chapters} chapter${chapters === 1 ? "" : "s"} and ${links} linked note page${links === 1 ? "" : "s"}: ${origin}/study/${id}`);
    },
  );

  return server;
}
