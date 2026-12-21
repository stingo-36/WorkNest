import "server-only";

import type { JSONContent } from "@tiptap/core";

import { pick, titles } from "@/lib/claude-artifacts";
import { ARTIFACT_NODE } from "@/lib/note-artifacts";
import { getNote, listNotebookOutline } from "@/lib/note-store";
import { type ActionResult, fail, ok } from "@/lib/result";

/**
 * Reading notebook pages for Claude, as Markdown. Owner-scoped like every other
 * read (`getNote` filters by userId). Failures name what does exist, so Claude
 * can ask the user instead of guessing.
 */

/** Most text one call returns; a whole section can be long. */
export const MAX_READ_CHARS = 60_000;

function inline(node: JSONContent): string {
  if (node.type === "hardBreak") return "  \n";
  if (node.type === "image") return `![${String(node.attrs?.alt ?? "")}](${String(node.attrs?.src ?? "")})`;
  if (node.type !== "text") return (node.content ?? []).map(inline).join("");
  let value = node.text ?? "";
  const marks = node.marks ?? [];
  // a pasted method pill reads best as code ("`POST` /users"); cards fall through to their blocks
  if (marks.some((m) => m.type === "code" || m.type === "badge")) value = `\`${value}\``;
  for (const mark of marks) {
    if (mark.type === "bold") value = `**${value}**`;
    if (mark.type === "italic") value = `*${value}*`;
    if (mark.type === "strike") value = `~~${value}~~`;
    if (mark.type === "highlight") value = `==${value}==`;
  }
  const link = marks.find((m) => m.type === "link");
  if (link?.attrs?.href) value = node.text === link.attrs.href ? `<${value}>` : `[${value}](${String(link.attrs.href)})`;
  return value;
}

const indent = (text: string, by: string) => text.split("\n").map((line, i) => (i === 0 || !line ? line : by + line)).join("\n");

function cell(node: JSONContent) {
  return (node.content ?? []).map(block).join(" ").replace(/\n+/g, " ").replace(/\|/g, "\\|").trim();
}

function block(node: JSONContent): string {
  const children = node.content ?? [];
  const blocks = () => children.map(block).filter(Boolean).join("\n\n");
  switch (node.type) {
    case "doc":
      return blocks();
    case "paragraph":
      return children.map(inline).join("");
    case "heading":
      return `${"#".repeat(Number(node.attrs?.level ?? 2))} ${children.map(inline).join("")}`;
    case "bulletList":
    case "orderedList":
    case "taskList":
      return children
        .map((item, i) => {
          const marker = node.type === "orderedList" ? `${Number(node.attrs?.start ?? 1) + i}. ` : node.type === "taskList" ? `- [${item.attrs?.checked ? "x" : " "}] ` : "- ";
          const body = (item.content ?? []).map(block).filter(Boolean).join("\n");
          return marker + indent(body, " ".repeat(marker.length));
        })
        .join("\n");
    case "blockquote":
      return blocks().split("\n").map((line) => `> ${line}`).join("\n");
    case "codeBlock":
      return `\`\`\`${String(node.attrs?.language ?? "")}\n${children.map((c) => c.text ?? "").join("").replace(/\n$/, "")}\n\`\`\``;
    case "horizontalRule":
      return "---";
    case "image":
      return inline(node);
    case ARTIFACT_NODE:
      return `[HTML artifact: ${String(node.attrs?.title ?? "untitled")} (not shown here)]`;
    case "table": {
      const rows = children.map((row) => (row.content ?? []).map(cell));
      if (!rows.length) return "";
      const width = Math.max(...rows.map((r) => r.length));
      const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? "").join(" | ")} |`;
      return [line(rows[0]), line(Array(width).fill("---")), ...rows.slice(1).map(line)].join("\n");
    }
    default:
      return blocks();
  }
}

/** A note page's stored editor JSON as Markdown. */
export function docToMarkdown(doc: unknown): string {
  if (!doc || typeof doc !== "object") return "";
  return block(doc as JSONContent).replace(/\n{3,}/g, "\n\n").trim();
}

export type ReadTarget = { notebook: string; section?: string; page?: string };

/**
 * One page, every page of a section, or (with neither) the notebook's outline
 * with page titles. Returns the text to hand back, already capped.
 */
export async function readForClaude(userId: string, to: ReadTarget, origin: string): Promise<ActionResult<string>> {
  const notebooks = await listNotebookOutline(userId);
  const found = pick(notebooks, to.notebook, "notebook");
  if (!found.ok) return found;
  if (!found.data) return fail("NOT_FOUND", `There is no notebook called "${to.notebook}". ${notebooks.length ? `The notebooks are: ${titles(notebooks)}.` : "There are no notebooks yet."}`);

  const note = await getNote(userId, found.data.id);
  if (!note) return fail("NOT_FOUND", `"${found.data.title}" was just removed.`);
  const link = `${origin}/notes/${note.id}`;

  let sections = note.sections;
  if (to.section) {
    const section = pick(note.sections, to.section, "section");
    if (!section.ok) return section;
    if (!section.data) return fail("NOT_FOUND", `"${note.title}" has no section called "${to.section}". ${note.sections.length ? `Its sections are: ${titles(note.sections)}.` : "It has no sections yet."}`);
    sections = [section.data];
  }

  if (!to.section && !to.page) {
    const outline = note.sections.map((s) => `## ${s.title}\n${s.pages.map((p) => `- ${p.title}`).join("\n") || "(no pages)"}`).join("\n\n");
    return ok(`# ${note.title}\n${link}\n\n${outline || "(no sections)"}\n\nPass section, page or both to read pages.`);
  }

  let pages = sections.flatMap((s) => s.pages.map((p) => ({ ...p, section: s.title })));
  if (to.page) {
    const page = pick(pages, to.page, "page");
    if (!page.ok) return page;
    if (!page.data) return fail("NOT_FOUND", `There is no page called "${to.page}"${to.section ? ` in "${sections[0].title}"` : ` in "${note.title}"`}. The pages are: ${titles(pages) || "none"}.`);
    pages = [page.data];
  }
  if (!pages.length) return ok(`"${sections[0].title}" in "${note.title}" has no pages yet.`);

  let out = `# ${note.title}\n${link}`;
  for (const page of pages) {
    const piece = `\n\n---\n\n## ${page.section} / ${page.title}\n${link}#page-${page.id}\n\n${docToMarkdown(page.content) || "(empty page)"}`;
    if (out.length + piece.length > MAX_READ_CHARS) {
      const rest = pages.slice(pages.indexOf(page));
      out += `\n\n---\n\n[Stopped at ${MAX_READ_CHARS.toLocaleString("en")} characters. Not shown: ${titles(rest)}. Read them one at a time with page.]`;
      if (page === pages[0]) out += ` (This page alone is ${piece.length.toLocaleString("en")} characters; its start follows.)\n\n${piece.slice(0, MAX_READ_CHARS - out.length)}`;
      break;
    }
    out += piece;
  }
  return ok(out);
}
