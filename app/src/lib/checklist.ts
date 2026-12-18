/**
 * The checklist inside a personal to-do (2026-12-11). It is stored in the to-do's own
 * text, so nothing else had to change: a line starting `[ ] ` or `[x] ` is an item, the
 * lines under it belong to it, and a blank line ends it. Every other line is plain text.
 * Pure: used by the editor, the rows and the server.
 */

/**
 * A personal to-do's whole text: title, new line, body. No real limit (2026-12-18: the
 * old 1,000 cut off pasted notes); this only guards against a runaway paste. The column
 * is `text` and a server action body tops out at 1 MB anyway.
 */
export const PERSONAL_MAX = 500_000;
export const PERSONAL_TITLE_MAX = 80;

const ITEM = /^\[([ xX])\](?: (.*))?$/;

export type ChecklistBlock = { checked: boolean | null; text: string };

export const isChecklistLine = (line: string) => ITEM.test(line);

/** Items carry `checked`; plain lines have `checked: null`, one block per line. */
export function parseChecklist(body: string): ChecklistBlock[] {
  const blocks: ChecklistBlock[] = [];
  let item: ChecklistBlock | null = null;
  for (const line of body.split(/\r?\n/)) {
    const found = ITEM.exec(line);
    if (found) {
      item = { checked: found[1] !== " ", text: found[2] ?? "" };
      blocks.push(item);
    } else if (item) {
      if (line.trim()) item.text += `\n${line}`;
      else item = null;
    } else blocks.push({ checked: null, text: line });
  }
  return blocks;
}

/** The opposite of `parseChecklist`. Items left empty are dropped. */
export function formatChecklist(blocks: ChecklistBlock[]): string {
  const lines: string[] = [];
  let afterItem = false;
  for (const { checked, text } of blocks) {
    if (checked === null) {
      if (afterItem) lines.push("");
      if (text.trim() || !afterItem) lines.push(text);
      afterItem = false;
      continue;
    }
    const clean = text.trim().replace(/\n\s*\n+/g, "\n");
    if (!clean) continue;
    lines.push(`[${checked ? "x" : " "}] ${clean}`);
    afterItem = true;
  }
  return lines.join("\n").trim();
}

/**
 * Tick or untick item `index` in a to-do's text. Null when that line is no longer the
 * one the user saw (`line` is its first line), so a tick never lands on another item.
 */
export function tickChecklist(subject: string, index: number, line: string, done: boolean): string | null {
  let at = -1;
  let changed = false;
  const next = subject.split("\n").map((row) => {
    const found = ITEM.exec(row);
    if (!found || ++at !== index || (found[2] ?? "") !== line) return row;
    changed = true;
    return `[${done ? "x" : " "}] ${line}`;
  });
  return changed ? next.join("\n") : null;
}

/** Every item ticked: the to-do's own tick finishes its items with it (2026-12-17). */
export const tickAll = (subject: string) => subject.split("\n").map((row) => row.replace(/^\[ \](?= |$)/, "[x]")).join("\n");

/** A pasted line, with or without a bullet or a box in front: "- [x] Done", "• Milk", "Milk". */
const PASTED = /^\s*(?:[-*•+]\s+)?(?:\[([ xX])\](?:\s+|$))?(.*)$/;

/**
 * Pasted text that reads as Markdown (a heading, code, bold, a link, a numbered list, a
 * table or a quote): it pastes as written, so it renders (2026-12-18). Only its "- [ ]"
 * lines become checkboxes. A plain list of lines still pastes as one checkbox each.
 */
export const looksLikeMarkdown = (text: string) =>
  /^\s*(#{1,6}\s|```|>\s|\d+[.)]\s|\|.*\|)|\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)/m.test(text);

/** Markdown as a to-do body: "- [ ] x" lines become items, every other line stays as written. */
export function markdownBody(text: string): string {
  return formatChecklist(text.split(/\r?\n/).map((line) => {
    const task = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(line);
    return task ? { checked: task[1] !== " ", text: task[2] } : { checked: null, text: line.trimEnd() };
  }));
}

/** Pasted text as items, one for each written line. */
export function pastedItems(text: string): Array<{ checked: boolean; text: string }> {
  return text.split(/\r?\n/).flatMap((line) => {
    const [, box, words = ""] = PASTED.exec(line) ?? [];
    return words.trim() ? [{ checked: box !== undefined && box !== " ", text: words.trim() }] : [];
  });
}

/** A to-do's whole text to paste elsewhere: items become "- [ ] …", the Markdown most apps read. */
export const checklistAsText = (subject: string) => subject.split("\n").map((row) => (isChecklistLine(row) ? `- ${row}` : row)).join("\n").trim();
