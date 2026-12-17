import type { DayType } from "@/components/work-log/day-type";
import type { WorkflowStatus } from "@/lib/workflow-status";

/**
 * A work log as plain lines ("write it in one go", 2026-12-10).
 *
 * The Work Logs page shows a day as text, one thing per line, and reads it back
 * into meetings, tickets, other work and links. Both sides use this file: the
 * page for the live preview, `lib/day-write.ts` for the save, so what you see is
 * what gets stored. No AI here: the rules below are the whole story.
 *
 *   ASU-1234 fixed the export     a ticket (a key you already have, or a new one)
 *   Daily standup: no blockers    a meeting
 *   T-26057 fixed the export      a ticket for sure, known or new
 *   M-Design chat: agreed colours a meeting for sure, whatever it's called
 *   https://example.com/pr/12     a link
 *   Holiday / Leave               the day's type
 *   anything else                 other work
 *     an indented line            carries on the line above it
 *
 * `serializeDay` and `parseDay` are inverses: reading back an untouched day gives
 * the same items, which is how the save knows what you actually changed.
 */

export type KnownTicket = { key: string; title: string; status: WorkflowStatus };

export type LineContext = {
  tickets: KnownTicket[];
  /** Meeting names to recognise: the user's default meetings plus the day's own. */
  meetings: string[];
  ticketsEnabled: boolean;
};

export type DayLines = {
  dayType: DayType;
  meetings: Array<{ name: string; text: string }>;
  tickets: Array<{ key: string; text: string }>;
  other: string[];
  links: string[];
};

/** What a log holds, in the shape `serializeDay` writes out. */
export type StoredDay = {
  dayType: DayType;
  meetings: Array<{ name: string; notes: string }>;
  tickets: Array<{ key: string; description: string }>;
  learningNotes: string;
  links: string[];
};

const INDENT = "  ";

/** "Daily standup", "ASU Sync-up", "1:1": a name ending like this before a colon is a meeting. */
const MEETING_WORD = /\b(?:meeting|stand-?up|sync(?:-?up)?|planning|retro(?:spective)?|review|call|demo|pairing|refinement|1[:-]1)$/i;
/** These count without a colon; "call", "review" and the like are too often verbs. */
const MEETING_START = /^(stand-?up|retro)\b[\s:,–—-]*(.*)$/i;

const loose = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** The known name someone means by "standup": an exact match, or the only one containing it. */
function meetingName(typed: string, known: string[]): string {
  const name = typed.trim().replace(/\s+/g, " ");
  const want = loose(name);
  const exact = known.find((item) => loose(item) === want);
  if (exact) return exact;
  const containing = want ? known.filter((item) => loose(item).includes(want)) : [];
  if (containing.length === 1) return containing[0];
  return name.charAt(0).toUpperCase() + name.slice(1);
}

type Line =
  | { kind: "off"; dayType: Exclude<DayType, "Work"> }
  | { kind: "link"; url: string }
  | { kind: "meeting"; name: string; text: string }
  | { kind: "ticket"; key: string; text: string }
  | { kind: "other"; text: string };

function readLine(line: string, ctx: LineContext, byKey: Map<string, KnownTicket>): Line {
  if (/^https?:\/\/\S+$/i.test(line) && URL.canParse(line)) return { kind: "link", url: line };

  const off = /^(holiday|leave)\.?$/i.exec(line);
  if (off) return { kind: "off", dayType: off[1].toLowerCase() === "holiday" ? "Holiday" : "Leave" };

  const other = /^other:\s*(.*)$/i.exec(line);
  if (other) return { kind: "other", text: other[1] };

  const marked = readMarked(line, ctx, byKey);
  if (marked) return marked;

  // Meetings before tickets: "ASU Sync-up: agreed ASU-1234" is the meeting.
  const known = ctx.meetings.find((name) => {
    if (line.slice(0, name.length).toLowerCase() !== name.toLowerCase()) return false;
    return /^\s*(?::|$)/.test(line.slice(name.length));
  });
  if (known) return { kind: "meeting", name: known, text: line.slice(known.length).replace(/^\s*:?\s*/, "") };
  const named = /^([^\n]{1,80}?)\s*:\s+(.*)$/.exec(line) ?? /^([^\n]{1,80}?)\s*:$/.exec(line);
  if (named && MEETING_WORD.test(named[1]) && !byKey.has(named[1].toUpperCase())) {
    return { kind: "meeting", name: meetingName(named[1], ctx.meetings), text: named[2] ?? "" };
  }
  const started = MEETING_START.exec(line);
  if (started) return { kind: "meeting", name: meetingName(started[1], ctx.meetings), text: started[2] };

  if (ctx.ticketsEnabled) {
    const first = /^([A-Za-z0-9][A-Za-z0-9_-]*)(?=$|[\s:,.])/.exec(line)?.[1];
    if (first) {
      const ticket = byKey.get(first.toUpperCase());
      const text = line.slice(first.length).replace(/^\s*(?:[:,.]|[–—-](?=\s))?\s*/, "");
      // A key with no digit ("TEST") has to be typed in capitals, so "test the form" stays a sentence.
      if (ticket && (/\d/.test(first) || first === ticket.key)) return { kind: "ticket", key: ticket.key, text };
      if (looksLikeKey(first, ctx.tickets)) return { kind: "ticket", key: first.toUpperCase(), text };
    }
    // A ticket you have, named mid-sentence: "paired with Jo on ASU-1234". The sentence stays whole.
    for (const match of line.matchAll(/\b[A-Za-z][A-Za-z0-9]*[-_]\d+\b/g)) {
      const ticket = byKey.get(match[0].toUpperCase());
      if (ticket) return { kind: "ticket", key: ticket.key, text: line };
    }
  }
  return { kind: "other", text: line };
}

/**
 * "T-…" and "M-…" say outright what a line is, for a ticket number or a meeting
 * name the other rules can't recognise. The mark itself isn't stored.
 */
function readMarked(line: string, ctx: LineContext, byKey: Map<string, KnownTicket>): Line | null {
  // Just the mark, nothing after it yet: an empty line.
  if (/^[TM]-$/.test(line)) return { kind: "other", text: "" };

  const ticket = ctx.ticketsEnabled ? /^T-\s*([A-Za-z0-9][A-Za-z0-9_-]*)(?=$|[\s:,.])(.*)$/i.exec(line) : null;
  // A real key that starts with "T-" is left to the ordinary rule.
  if (ticket && !byKey.has(`T-${ticket[1].toUpperCase()}`)) {
    const key = ticket[1].toUpperCase();
    if (byKey.has(key) || /^(?:\d{3,10}|[A-Z][A-Z0-9]{0,9}-\d{1,6})$/.test(key)) {
      return { kind: "ticket", key, text: ticket[2].replace(/^\s*(?:[:,.]|[–—-](?=\s))?\s*/, "") };
    }
  }

  const meeting = /^M-\s*(\S.*)$/.exec(line)?.[1];
  // "M-12" may be a ticket the user really has.
  if (!meeting || byKey.has(/^\S+?(?=$|[\s:,.])/.exec(line)?.[0].toUpperCase() ?? "")) return null;
  const named = /^([^:]{1,80}?)\s*:(?:\s+(.*))?$/.exec(meeting);
  if (named) return { kind: "meeting", name: meetingName(named[1], ctx.meetings), text: named[2] ?? "" };
  const known = ctx.meetings.find((name) => meeting.slice(0, name.length).toLowerCase() === name.toLowerCase() && /^(?:\s|$)/.test(meeting.slice(name.length)));
  if (known) return { kind: "meeting", name: known, text: meeting.slice(known.length).trim() };
  const started = MEETING_START.exec(meeting);
  if (started) return { kind: "meeting", name: meetingName(started[1], ctx.meetings), text: started[2] };
  // No name given: the words are the notes, so nothing typed is lost.
  return { kind: "meeting", name: "Meeting", text: meeting };
}

/** A key we haven't seen: one of the user's prefixes, or clearly a key ("OPS-204", not "step-1"). */
function looksLikeKey(token: string, tickets: KnownTicket[]): boolean {
  const match = /^([A-Za-z][A-Za-z0-9]{1,9})-(\d{1,6})$/.exec(token);
  if (!match) return false;
  const prefix = `${match[1].toUpperCase()}-`;
  if (tickets.some((ticket) => ticket.key.startsWith(prefix))) return true;
  return match[2].length >= 3 || (match[2].length === 2 && token === token.toUpperCase());
}

/** The day's text as items. Two lines for one ticket or meeting are joined: a day holds one of each. */
export function parseDay(text: string, ctx: LineContext): DayLines {
  const byKey = new Map(ctx.tickets.map((ticket) => [ticket.key.toUpperCase(), ticket]));
  const blocks: string[][] = [];
  let blanks = 0;
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    if (!line) {
      blanks += 1;
      continue;
    }
    const carriesOn = /^(?: {2}|\t)/.test(line) && blocks.length > 0;
    if (carriesOn) blocks[blocks.length - 1].push(...Array<string>(blanks).fill(""), line.replace(/^(?: {2}|\t)/, ""));
    else blocks.push([line.trim()]);
    blanks = 0;
  }

  const day: DayLines = { dayType: "Work", meetings: [], tickets: [], other: [], links: [] };
  const join = (first: string, rest: string[]) => [...(first ? [first] : []), ...rest].join("\n").trimEnd();
  for (const [head, ...rest] of blocks) {
    const line = readLine(head, ctx, byKey);
    if (line.kind === "off") day.dayType = line.dayType;
    else if (line.kind === "link") {
      if (!day.links.includes(line.url)) day.links.push(line.url);
    } else if (line.kind === "other") day.other.push(join(line.text, rest));
    else if (line.kind === "meeting") {
      const body = join(line.text, rest);
      const same = day.meetings.find((item) => loose(item.name) === loose(line.name));
      if (same) same.text = [same.text, body].filter(Boolean).join("\n");
      else day.meetings.push({ name: line.name, text: body });
    } else {
      const body = join(line.text, rest);
      const same = day.tickets.find((item) => item.key === line.key);
      if (same) same.text = [same.text, body].filter(Boolean).join("\n");
      else day.tickets.push({ key: line.key, text: body });
    }
  }
  day.other = day.other.filter(Boolean);
  return day;
}

/**
 * Where the day already writes about the ticket or meeting `start` would begin,
 * so a button adds to that item instead of starting it twice. `end` is the
 * offset after its last line; `bare` means it has no words yet.
 */
export function findItem(text: string, start: string, ctx: LineContext): { end: number; bare: boolean } | null {
  const byKey = new Map(ctx.tickets.map((ticket) => [ticket.key.toUpperCase(), ticket]));
  const want = readLine(start.trim(), ctx, byKey);
  if (want.kind !== "ticket" && want.kind !== "meeting") return null;
  let found: { end: number; bare: boolean } | null = null;
  let inside = false;
  let at = 0;
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    if (line && inside && /^(?: {2}|\t)/.test(line)) found = { end: at + line.length, bare: false };
    else if (line) {
      if (found) return found;
      const read = readLine(line.trim(), ctx, byKey);
      inside = (read.kind === "ticket" && want.kind === "ticket" && read.key === want.key) || (read.kind === "meeting" && want.kind === "meeting" && loose(read.name) === loose(want.name));
      if (inside && (read.kind === "ticket" || read.kind === "meeting")) found = { end: at + line.length, bare: !read.text };
    }
    at += raw.length + 1;
  }
  return found;
}

/** `head` plus a body: the first line beside it, the rest indented under it. */
function block(head: string, body: string): string {
  const lines = body.replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").replace(/^\s*\n/, "").trimEnd().split("\n");
  // Punctuation at the start (a list, a quote) would be read as the separator, so it goes below.
  const beside = /^[^\s:,.–—-]/.test(lines[0]) ? lines.shift()! : "";
  return [[head, beside].filter(Boolean).join(" "), ...lines.map((line) => (line ? INDENT + line : ""))].join("\n");
}

/** A saved day as text: day off, meetings, tickets, other work, links. */
export function serializeDay(day: StoredDay, ctx: LineContext): string {
  const byKey = new Map(ctx.tickets.map((ticket) => [ticket.key.toUpperCase(), ticket]));
  return [
    ...(day.dayType === "Work" ? [] : [day.dayType]),
    // Empty cards (the default meetings of a new day) aren't things that happened.
    ...day.meetings.filter((meeting) => meeting.notes.trim()).map((meeting) => block(`${meeting.name}:`, meeting.notes)),
    ...(ctx.ticketsEnabled ? day.tickets.map((ticket) => block(ticket.key, ticket.description)) : []),
    ...splitOther(day.learningNotes).map((item) => {
      const [head, ...rest] = item.split("\n");
      // "Other:" only when the line would otherwise be read as something else.
      const read = readLine(head, ctx, byKey);
      const plain = read.kind === "other" && read.text === head && head.trim() === head;
      return [plain ? head : `Other: ${head.trim()}`, ...rest.map((line) => (line ? INDENT + line : ""))].join("\n");
    }),
    ...day.links,
  ].join("\n");
}

/**
 * Other work is one Markdown field. A flat bullet list or single-line paragraphs
 * become one item each; anything richer (headings, code, tables) stays one item.
 */
export function splitOther(notes: string): string[] {
  const text = notes.replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").replace(/^\n+/, "").trimEnd();
  if (!text.trim()) return [];
  const lines = text.split("\n");
  const isBullet = (line: string) => /^[-*] \S/.test(line);
  if (isBullet(lines[0]) && lines.every((line) => !line || isBullet(line) || /^ {2}/.test(line))) {
    const items: string[] = [];
    for (const line of lines) {
      if (isBullet(line)) items.push(line.slice(2));
      else items[items.length - 1] += `\n${line.slice(2)}`;
    }
    return items.map((item) => item.trimEnd());
  }
  const paragraphs = text.split(/\n{2,}/);
  const simple = paragraphs.every((part) => !part.includes("\n") && !/^(?:\s|#|>|```|\||[-*+] |\d+[.)] )/.test(part));
  return simple ? paragraphs : [text];
}

/** The reverse: one item as plain text, several as a bullet list. */
export function joinOther(items: string[]): string {
  if (items.length < 2) return items[0] ?? "";
  return items.map((item) => `- ${item.split("\n").map((line, index) => (index && line ? INDENT + line : line)).join("\n")}`).join("\n");
}

/** The status the words give a ticket, or null when they don't mention one. */
export function spokenStatus(text: string): WorkflowStatus | null {
  const said = (pattern: RegExp) =>
    [...text.matchAll(pattern)].some((match) => !/\b(?:not|nothing|never|no longer|isn['’]t|wasn['’]t|aren['’]t|almost|nearly|half|partly)\s+(?:\w+\s+)?$/i.test(text.slice(0, match.index)));
  if (said(/\bblocked\b|\bwaiting (?:on|for)\b/gi)) return "Blocked";
  if (said(/\breleased\b|\bwent live\b|\blive (?:on|in) prod(?:uction)?\b/gi)) return "Released";
  if (said(/\bready for prod(?:uction)?\b/gi)) return "ReadyForProduction";
  if (said(/\b(?:to|in|with|ready for) QA\b/gi)) return "SentToQA";
  if (said(/\b(?:merged|finished|done)\b/gi)) return "Done";
  return null;
}

/** How one ticket was saved on this day. */
export type SavedTicket = { text: string; status: WorkflowStatus };

/**
 * The status a ticket gets when the day is saved. A status picked by hand wins.
 * Words count only when they're new: fixing a typo in a line saved earlier must
 * not undo a status set since. Otherwise the ticket keeps the one it has.
 */
export function ticketStatusFor(
  text: string,
  { picked, saved, current }: { picked?: WorkflowStatus; saved?: SavedTicket; current?: WorkflowStatus },
): WorkflowStatus {
  if (picked) return picked;
  const spoken = spokenStatus(text);
  if (saved) return spoken && spoken !== spokenStatus(saved.text) ? spoken : saved.status;
  return spoken ?? current ?? "InProgress";
}

/** One day as the Work Logs page opens it and as a save returns it. */
export type WriteDay = {
  /** YYYY-MM-DD */
  date: string;
  workLogId: string | null;
  /** null for an auto-title ("Daily Work Log", …). */
  title: string | null;
  /** The saved day as text; what `base` is compared with on save. */
  text: string;
  /** Meeting names on this log, so a one-off meeting is recognised too. */
  meetings: string[];
  tickets: Record<string, SavedTicket>;
  /** File attachments have no line; the page only lists them. */
  files: Array<{ id: string; name: string }>;
  /** The AI summary, if one was written. */
  summary: string | null;
  /** When the summary was written (ISO), for "written 6:40 pm". */
  summaryGeneratedAt: string | null;
  /** The log was edited after the summary was written. */
  summaryStale: boolean;
  updatedAt: string | null;
};
