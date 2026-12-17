/**
 * What a project is about, taken from its README: the words under the title, up to
 * the first section about something else (install, usage, license…). Plain text out.
 * Pure, so no AI and nothing leaves WorkNest.
 */

const ABOUT_MAX = 900;

/** README.md first, then the other usual spellings. */
const NAMES = /^readme(?:\.(md|markdown|mdown|mkdn|txt|rst|adoc))?$/i;

export function readmeName(files: string[]): string | null {
  const found = files.filter((name) => NAMES.test(name));
  return found.find((name) => /\.(?:md|markdown)$/i.test(name)) ?? found[0] ?? null;
}

/** Sections that still say what the project is; any other ends the description. */
const ABOUT_HEADING = /\b(?:about|overview|introduction|intro|description|summary|what|why|purpose|features?|highlights)\b/i;
const CONTENTS_HEADING = /\bcontents\b|\btoc\b/i;

/** Inline Markdown and HTML → the words. Cut first: anyone can write a README, and these patterns are slow on endless brackets. */
function plain(text: string) {
  return text
    .slice(0, ABOUT_MAX * 3)
    .replace(/!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])/g, "")
    .replace(/\[([^\]]*)\](?:\([^)]*\)|\[[^\]]*\])/g, "$1")
    .replace(/<(https?:[^>\s]+)>/g, "$1")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^\w*])[*_]([^*_\s][^*_]*)[*_](?![\w*])/g, "$1$2")
    .replace(/`+/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/\\([\\`*_{}[\]()#+\-.!>])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Without `<!-- … -->`, in one pass. */
function withoutComments(text: string) {
  let out = "";
  let from = 0;
  for (;;) {
    const start = text.indexOf("<!--", from);
    if (start < 0) return out + text.slice(from);
    out += text.slice(from, start);
    const end = text.indexOf("-->", start + 4);
    if (end < 0) return out;
    from = end + 3;
  }
}

function shorten(text: string) {
  if (text.length <= ABOUT_MAX) return text;
  const cut = text.slice(0, ABOUT_MAX);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("\n"));
  return end > ABOUT_MAX / 2 ? cut.slice(0, end + 1).trim() : `${cut.slice(0, cut.lastIndexOf(" ")).trim()}…`;
}

/** Empty when the README has no description to take. */
export function aboutFromReadme(readme: string): string {
  const text = readme.slice(0, 40_000).replace(/\r\n?/g, "\n").replace(/^---\n[\s\S]*?\n---(?:\n|$)/, "");
  const lines = withoutComments(text).split("\n");

  const blocks: string[] = [];
  let paragraph: string[] = [];
  let skipping = false;
  /** Inside a code block: the mark that closes it. */
  let fence = "";
  let length = 0;
  const close = () => {
    const text = plain(paragraph.join(" "));
    paragraph = [];
    // A row of badges or links leaves nothing worth reading.
    if (!/\p{L}{2}/u.test(text)) return;
    blocks.push(text);
    length += text.length;
  };

  for (let at = 0; at < lines.length && length < ABOUT_MAX; at += 1) {
    const line = lines[at]!.slice(0, ABOUT_MAX * 3);
    const mark = /^ {0,3}(```|~~~)/.exec(line)?.[1];
    if (fence) { if (mark === fence) fence = ""; continue; }
    if (mark) { close(); fence = mark; continue; }
    // "Title" over a row of === or --- is a heading too.
    const underlined = /^\s*\S/.test(line) && /^ {0,3}(?:={3,}|-{3,})\s*$/.test(lines[at + 1] ?? "");
    const heading = underlined ? line : /^ {0,3}#{1,6}\s+(.*)$/.exec(line)?.[1];
    if (heading !== undefined) {
      close();
      if (underlined) at += 1;
      skipping = CONTENTS_HEADING.test(heading);
      if (blocks.length && !skipping && !ABOUT_HEADING.test(heading)) break;
      continue;
    }
    if (skipping) continue;
    if (!line.trim() || /^\s*(?:[-*_]\s*){3,}$/.test(line) || /^\s*\|/.test(line) || /^\s*\[[^\]]+\]:\s/.test(line)) { close(); continue; }
    const item = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (item) { close(); paragraph = [`• ${item[1]}`]; continue; }
    paragraph.push(line.replace(/^\s*>\s?(?:\[![A-Z]+\])?/, ""));
  }
  close();
  return shorten(blocks.reduce((text, block) => `${text}${text ? (block.startsWith("•") ? "\n" : "\n\n") : ""}${block}`, ""));
}
