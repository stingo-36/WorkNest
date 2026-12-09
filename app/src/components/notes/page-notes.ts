import type { JSONContent } from "@tiptap/core";

import { ARTIFACT_NODE } from "@/lib/note-artifacts";

import { EMPTY_NOTE_DOC } from "./editor-extensions";

/** An artifact taken out of a page, and how many of the page's other blocks came before it. */
type Placed = { before: number; node: JSONContent };

/**
 * A page split into its written notes and its artifacts, so the study view can
 * edit the notes on their own — there is no way to delete the artifact from
 * there by selecting everything. `joinNotes` puts them back.
 */
export function splitNotes(content: unknown): { notes: JSONContent; artifacts: Placed[] } {
  const blocks = (content as JSONContent | null)?.content ?? [];
  const notes: JSONContent[] = [];
  const artifacts: Placed[] = [];
  for (const node of blocks) {
    if (node.type === ARTIFACT_NODE) artifacts.push({ before: notes.length, node });
    else notes.push(node);
  }
  return { notes: notes.length ? { type: "doc", content: notes } : EMPTY_NOTE_DOC, artifacts };
}

/**
 * Copied through JSON because the editor's `attrs` have no prototype, and a server
 * action can't receive objects like that.
 */
export function joinNotes(notes: JSONContent, artifacts: Placed[]): JSONContent {
  const blocks = [...(notes.content ?? [])];
  // Last first, so an insert never shifts the place of the ones still to go in.
  for (const { before, node } of [...artifacts].reverse()) blocks.splice(Math.min(before, blocks.length), 0, node);
  return JSON.parse(JSON.stringify({ type: "doc", content: blocks })) as JSONContent;
}
