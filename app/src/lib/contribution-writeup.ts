import { Lexer, type Token, type Tokens } from "marked";

/**
 * Reads one issue's part of the owner's docs/issues.md, which the Mac check sends
 * as written. Shared by the details page and the server. An entry looks like:
 *
 *   ## 2026-12-21: Google Tag (module)
 *   - **Issue:** [#3645453: What's wrong](https://www.drupal.org/…)
 *   - **Status:** …
 *   ### Comment to add
 *   > The text to paste
 *
 * Any label and any ### heading works: they show in the file's order.
 */

export type WriteUpField = { label: string; value: string };
/** A run of text under one small heading, e.g. "How to test". `heading` is null before the first. */
export type WriteUpPart = { heading: string | null; text: string };
export type WriteUpSection = {
  title: string;
  /** `**Title:** …` lines outside the quote: pasted on their own. */
  fields: WriteUpField[];
  /** What to paste: the quoted text without its ">", or the whole section when nothing is quoted. */
  body: string;
  parts: WriteUpPart[];
};
export type WriteUpEntry = { date: string | null; name: string; facts: WriteUpField[]; sections: WriteUpSection[] };

const options = { gfm: true };
const lex = (text: string) => Lexer.lex(text, options) as Token[];
const rawOf = (tokens: Token[]) => tokens.map((token) => token.raw).join("").trim();

/** "**Status:** pushed" or "**Status**: pushed" */
function readField(text: string): WriteUpField | null {
  const match = /^\*\*([^*\n]{1,80}?)(?::\*\*|\*\*:)\s*([\s\S]+)$/.exec(text.trim());
  return match ? { label: match[1].trim(), value: match[2].trim() } : null;
}

/** A paragraph that is only bold words is a small heading: "**How to test**". */
function boldHeading(token: Token): string | null {
  if (token.type !== "paragraph") return null;
  const inner = (token as Tokens.Paragraph).tokens;
  return inner.length === 1 && inner[0].type === "strong" ? (inner[0] as Tokens.Strong).text : null;
}

/** Text under its small headings, for a panel. */
export function readParts(body: string): WriteUpPart[] {
  const parts: { heading: string | null; tokens: Token[] }[] = [{ heading: null, tokens: [] }];
  for (const token of lex(body)) {
    const heading = boldHeading(token) ?? (token.type === "heading" ? (token as Tokens.Heading).text : null);
    if (heading) parts.push({ heading, tokens: [] });
    else parts[parts.length - 1].tokens.push(token);
  }
  return parts.map(({ heading, tokens }) => ({ heading, text: rawOf(tokens) })).filter((part) => part.heading || part.text);
}

function readSection(title: string, tokens: Token[]): WriteUpSection {
  const fields: WriteUpField[] = [];
  const rest: Token[] = [];
  for (const token of tokens) {
    const field = token.type === "paragraph" ? readField(token.raw) : null;
    if (field) fields.push(field);
    else rest.push(token);
  }
  const quotes = rest.filter((token) => token.type === "blockquote") as Tokens.Blockquote[];
  // Words around a quote are a note to self, not part of what's pasted; they still show.
  const body = quotes.length ? quotes.map((quote) => quote.text.trim()).join("\n\n") : rawOf(rest);
  const around = quotes.length ? rawOf(rest.filter((token) => token.type !== "blockquote")) : "";
  return { title, fields, body, parts: [...(around ? [{ heading: null, text: around }] : []), ...readParts(body)] };
}

function readEntry(heading: string, tokens: Token[]): WriteUpEntry {
  const match = /^(\d{4}-\d{2}-\d{2})\s*[:,–—-]?\s*(.*)$/.exec(heading);
  const facts: WriteUpField[] = [];
  const intro: Token[] = [];
  const sections: { title: string; tokens: Token[] }[] = [];
  for (const token of tokens) {
    if (token.type === "heading") { sections.push({ title: (token as Tokens.Heading).text, tokens: [] }); continue; }
    if (sections.length) { sections[sections.length - 1].tokens.push(token); continue; }
    if (token.type !== "list") { intro.push(token); continue; }
    const items = (token as Tokens.List).items.map((item) => ({ item, field: readField(item.text) }));
    if (items.every(({ field }) => field)) facts.push(...items.map(({ field }) => field!));
    else intro.push(token);
  }
  const lead = rawOf(intro) ? [readSection("Overview", intro)] : [];
  return { date: match?.[1] ?? null, name: match ? match[2] : heading, facts, sections: [...lead, ...sections.map((section) => readSection(section.title, section.tokens))] };
}

/** The entries for one issue: usually one, more when it was worked on again later. */
export function readWriteUp(text: string): WriteUpEntry[] {
  const entries: { heading: string; tokens: Token[] }[] = [];
  for (const token of lex(text)) {
    if (token.type === "heading" && (token as Tokens.Heading).depth <= 2) entries.push({ heading: (token as Tokens.Heading).text, tokens: [] });
    else if (entries.length) entries[entries.length - 1].tokens.push(token);
  }
  return entries.map(({ heading, tokens }) => readEntry(heading, tokens));
}

const LINK = /\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/;
const fact = (entry: WriteUpEntry, label: RegExp) => entry.facts.find((item) => label.test(item.label))?.value ?? "";

/** The issue fork on git.drupalcode.org, from the "Fork branch" link. */
const forkOf = (entry: WriteUpEntry) => /https:\/\/git\.drupalcode\.org\/(?:issue|project)\/[a-z0-9_-]+(?=\/-\/)/.exec(fact(entry, /branch/i))?.[0] ?? null;

/** Commit hashes written as `2e978575` become links to the fork, when the entry says which fork. */
export function linkCommits(entry: WriteUpEntry): WriteUpField[] {
  const fork = forkOf(entry);
  if (!fork) return entry.facts;
  return entry.facts.map((item) => /^commits?$/i.test(item.label)
    ? { ...item, value: item.value.replace(/(?<!\[)`([0-9a-f]{7,40})`/g, (code, hash: string) => `[${code}](${fork}/-/commit/${hash})`) }
    : item);
}

/** What a new row needs, for an issue that's in the file but not in the table yet. Null when the entry has no usable issue link. */
export function rowFromWriteUp(text: string) {
  const entries = readWriteUp(text);
  for (const entry of entries) {
    const issue = LINK.exec(fact(entry, /^issue$/i));
    const project = issue && /^https:\/\/www\.drupal\.org\/project\/([a-z0-9_]{1,64})\/issues\/\d+/.exec(issue[2])?.[1];
    if (!issue || !project) continue;
    const branch = LINK.exec(fact(entry, /branch/i));
    const date = entry.date ? new Date(`${entry.date}T12:00:00Z`) : null;
    return {
      project,
      module: entry.name.replace(/\s*\((?:module|theme|core|profile)\)\s*$/i, "").slice(0, 80) || null,
      title: issue[1].replace(/^#?\d+\s*[:,-]?\s*/, "").slice(0, 300) || null,
      issueUrl: issue[2],
      branch: branch?.[1].replaceAll("`", "").slice(0, 255) || null,
      /** A link to the branch on the fork: it's been pushed. */
      pushed: forkOf(entry) !== null,
      date: date && !Number.isNaN(date.getTime()) ? date : null,
    };
  }
  return null;
}
