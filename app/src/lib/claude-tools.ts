import "server-only";

import { McpServer } from "@modelcontextprotocol/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { planArtifactSave, saveArtifactPage } from "@/lib/claude-artifacts";
import { type ClaudeCaller, createUploadPass, UPLOAD_PASS_MINUTES } from "@/lib/claude-connection";
import { listNotebookOutline } from "@/lib/note-store";
import { type ArtifactDestination, artifactDestinationSchema } from "@/lib/validation";

/**
 * What Claude can do in WorkNest, and all of it: see the names of notebooks and
 * sections, and save an artifact to a page. Nothing here deletes, or reads what
 * the user wrote.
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

export function createClaudeServer(caller: ClaudeCaller, origin: string) {
  const server = new McpServer(
    { name: "worknest", title: "WorkNest", version: "1.0.0" },
    { instructions: "WorkNest is the user's personal workspace. Use it to keep artifacts (self-contained HTML pages) in their notebooks, when they ask to save one. Notebooks hold sections, and sections hold pages; each artifact goes on its own page." },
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

  return server;
}
