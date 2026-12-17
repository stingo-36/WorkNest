/**
 * A day's AI summary split for the "Your log" card: a one-line gist, then
 * headed groups of bullets ("### Done", "### Still due", "### Follow-ups").
 * Summaries written before 2026-12-17 have no gist or headings: they come
 * back as one untitled group, so they still read as a plain list.
 */
export type SummaryTone = "done" | "due" | "follow";
export type SummaryGroup = { title: string | null; tone: SummaryTone | null; items: string[] };
export type SummaryParts = { gist: string | null; groups: SummaryGroup[] };

const HASH_HEADING = /^#{1,6}\s+(.+?)\s*:?$/;
const BOLD_HEADING = /^\*\*([^*]+?):?\*\*:?$/;
const BULLET = /^(?:[-*•]|\d+[.)])\s+(.*)$/;

const clean = (text: string) => text.replace(/\*\*|__|`/g, "").trim();

function toneOf(title: string): SummaryTone | null {
  if (/follow/i.test(title)) return "follow";
  if (/due|overdue|open|still|next/i.test(title)) return "due";
  if (/done|finished|work|completed/i.test(title)) return "done";
  return null;
}

export function summaryParts(text: string): SummaryParts {
  let gist: string | null = null;
  const groups: SummaryGroup[] = [];
  let current: SummaryGroup | null = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const heading = HASH_HEADING.exec(line) ?? BOLD_HEADING.exec(line);
    if (heading) {
      const title = clean(heading[1]);
      current = { title, tone: toneOf(title), items: [] };
      groups.push(current);
      continue;
    }
    const bullet = BULLET.exec(line);
    const item = clean(bullet ? bullet[1] : line);
    if (!item) continue;
    // Plain text before any list or heading is the gist; anywhere else it's one more item.
    if (!bullet && gist === null && !groups.length) {
      gist = item;
      continue;
    }
    if (!current) {
      current = { title: null, tone: null, items: [] };
      groups.push(current);
    }
    current.items.push(item);
  }
  return { gist, groups: groups.filter((group) => group.items.length) };
}
