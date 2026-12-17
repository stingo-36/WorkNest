import "server-only";

import { addDays, differenceInCalendarDays, format } from "date-fns";

import { TICKET_STATUS_LABELS } from "@/components/ui/ticket-status-badge";
import { EntryKind } from "@/generated/prisma/enums";
import { OPEN_ON_LISTS } from "@/lib/follow-ups";
import { getOpenRouterConfig } from "@/lib/ai-settings";
import { type AiFailure, openRouterComplete } from "@/lib/ai-summary";
import { prisma } from "@/lib/prisma";
import { getSprint, type SprintConfig } from "@/lib/sprint";
import { normalizeTicketStatus, type WorkflowStatus } from "@/lib/workflow-status";
import { formatDateKey } from "@/lib/worklogs";

/**
 * Reports: one "5-15 Report" per date range — a sprint, or any From–To picked in New
 * report (2026-12-17) — in the user's own doc format —
 *
 *   # {Name} 5-15 Report
 *   (dd-MM-yyyy to dd-MM-yyyy)
 *   ## Completed This Week   → ### group (ticket or topic) → bullets
 *   ## Problems or Blockers  → ### group → bullets
 *
 * The title and date lines are always written here; the body comes from AI
 * (OpenRouter, same key as work-log summaries) or is typed by the owner (2026-12-17).
 * Never built by code.
 */

/** `model` of a report the owner typed, so the page reads "Written by you". Null still means an old code-built one. */
const BY_HAND = "you";

const MAX_INPUT_CHARS = 40_000;
const MAX_REPORT_CHARS = 15_000;

const REPORT_PROMPT = `You write a developer's sprint status report from their daily work logs.
Reply with ONLY this Markdown structure, nothing before or after it:

## Completed This Week

### <Ticket 12345 - Short ticket title> or <Topic / site name - what was done>
- <bullet>
- <bullet>

(repeat ### groups)

## Problems or Blockers

### <Topic - short description>
- <bullet>

Rules:
- Group related work into 3–8 groups. Use "Ticket <key> - <title>" when the work is one ticket; otherwise a short topic title.
- 1–5 bullets per group, each one full past-tense sentence: what was done, where (dev/sandbox/live), verification, who was involved, and the outcome or current status.
- Merge repeated daily updates on the same work into one story; don't list days.
- Never make a group for meetings, sync-ups or discussions. Meeting notes are context only: use a detail from one only when it explains work in another group.
- Under "Problems or Blockers" list only real blockers, waiting-on items, unfinished work and overdue to-dos. If there are none, write a single bullet "- None." under that heading with no ### group.
- Use only facts in the logs. Never invent names, numbers or results. No preamble, no reasoning.`;

// ---------------------------------------------------------------------------
// Sprints
// ---------------------------------------------------------------------------

/** UTC-midnight calendar day for a local date — the storage form of WorkLog.date. */
function storageDay(local: Date) {
  return new Date(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()));
}

/** Local date from a "YYYY-MM-DD" key. */
function localFromKey(key: string) {
  return new Date(`${key}T00:00:00`);
}

function keyOf(local: Date) {
  return format(local, "yyyy-MM-dd");
}

/** Longest range New report takes. */
export const MAX_RANGE_DAYS = 366;

const RANGE_KEY = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/;
const RANGE_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A report's dates as one key, "2026-12-09..2026-12-22": the `?range=` of /reports. Sorts by date. */
export function rangeKey(start: Date, end: Date) {
  return `${keyOf(start)}..${keyOf(end)}`;
}

export type ReportRange = { key: string; start: Date; end: Date };

/**
 * One page on the Reports shelf: a report's own dates (2026-12-17), or a sprint that has
 * logs but no report yet. `current` = today falls inside it.
 */
export type ReportPage = ReportRange & { current: boolean; logCount: number; content: string | null };

/** A "YYYY-MM-DD" key as a local day, or null when it isn't a real date. */
function dayFromKey(key: string) {
  const day = localFromKey(key);
  return Number.isNaN(day.getTime()) || keyOf(day) !== key ? null : day;
}

/** The dates on the page: `?range=from..to` when valid, else the sprint holding `?sprint=` (any day in it), else this sprint. */
export function resolveRange({ range, sprint }: { range?: string; sprint?: string }, config: SprintConfig): ReportRange {
  const match = range?.match(RANGE_KEY);
  const start = match ? dayFromKey(match[1]!) : null;
  const end = match ? dayFromKey(match[2]!) : null;
  if (start && end && start <= end && differenceInCalendarDays(end, start) < MAX_RANGE_DAYS) return { key: rangeKey(start, end), start, end };
  const day = sprint && RANGE_DAY.test(sprint) ? dayFromKey(sprint) : null;
  const current = getSprint(day ?? new Date(), config);
  return { key: rangeKey(current.start, current.end), start: current.start, end: current.end };
}

/**
 * The shelf, newest first: the current sprint, every earlier sprint with work logs, every
 * report under its own dates, and `opened` (the range on the page, so one picked in New
 * report shows before it's written). Also every day with a log, "YYYY-MM-DD", so New
 * report can count the logs in any dates.
 */
export async function listReportPages(userId: string, config: SprintConfig, opened: ReportRange): Promise<{ pages: ReportPage[]; logDays: string[] }> {
  const [logs, reports] = await Promise.all([
    prisma.workLog.findMany({ where: { userId }, select: { date: true } }),
    // Reports without a model were code-built before AI-only (2026-10-02); ignored.
    prisma.sprintReport.findMany({ where: { userId, model: { not: null } }, select: { sprintStart: true, endDate: true, content: true } }),
  ]);
  const now = new Date();
  const today = keyOf(now);
  const thisSprint = getSprint(now, config);
  const pages = new Map<string, ReportPage>();
  const add = (start: Date, end: Date) => {
    // Nothing to write about yet.
    if (keyOf(start) > today) return;
    const key = rangeKey(start, end);
    if (!pages.has(key)) pages.set(key, { key, start, end, current: keyOf(start) <= today && today <= keyOf(end), logCount: 0, content: null });
    return pages.get(key)!;
  };
  add(thisSprint.start, thisSprint.end);
  add(opened.start, opened.end);
  // WorkLog.date's ISO prefix is the calendar day.
  const logDays = logs.map((log) => formatDateKey(log.date)).sort();
  for (const day of logDays) {
    const sprint = getSprint(localFromKey(day), config);
    if (sprint.offset <= thisSprint.offset) add(sprint.start, sprint.end);
  }
  for (const report of reports) {
    const page = add(localFromKey(formatDateKey(report.sprintStart)), localFromKey(formatDateKey(report.endDate)));
    if (page) page.content = report.content;
  }
  for (const page of pages.values()) {
    const [from, to] = page.key.split("..");
    page.logCount = logDays.filter((day) => day >= from! && day <= to!).length;
  }
  return { pages: [...pages.values()].sort((a, b) => b.key.localeCompare(a.key)), logDays: [...new Set(logDays)] };
}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

type SprintData = Awaited<ReturnType<typeof loadSprintData>>;

async function loadSprintData(userId: string, start: Date, end: Date, ticketsEnabled: boolean) {
  const from = storageDay(start);
  const to = storageDay(end);
  const [logs, completedTodos, overdueTodos] = await Promise.all([
    prisma.workLog.findMany({
      where: { userId, date: { gte: from, lte: to } },
      orderBy: { date: "asc" },
      select: {
        date: true,
        dayType: true,
        title: true,
        learningNotes: true,
        updatedAt: true,
        meetings: { where: { NOT: { notes: "" } }, orderBy: { order: "asc" }, select: { name: true, notes: true } },
        ticketUpdates: {
          orderBy: { createdAt: "asc" },
          select: { description: true, status: true, ticket: { select: { ticketId: true, title: true, projectName: true } } },
        },
      },
    }),
    prisma.followUp.findMany({
      where: { userId, kind: EntryKind.Task, personal: false, completedAt: { gte: start, lt: addDays(end, 1) } },
      select: { subject: true },
    }),
    // Due within or before the sprint and still not done when it ended.
    prisma.followUp.findMany({
      where: {
        userId,
        kind: EntryKind.Task,
        personal: false,
        dueDate: { lte: to },
        OR: [OPEN_ON_LISTS, { completedAt: { gte: addDays(end, 1) } }],
      },
      select: { subject: true },
    }),
  ]);
  return {
    logs: logs.map((log) => ({
      ...log,
      ticketUpdates: ticketsEnabled
        ? log.ticketUpdates.map((u) => ({ ...u, status: normalizeTicketStatus(u.status) as WorkflowStatus }))
        : [],
    })),
    completedTodos: [...new Set(completedTodos.map((t) => t.subject))],
    overdueTodos: [...new Set(overdueTodos.map((t) => t.subject))],
  };
}

/** Chronological plain text of the sprint — what the AI reads. */
function sprintAsText(data: SprintData) {
  const days = data.logs.map((log) => {
    const label = `${format(localFromKey(formatDateKey(log.date)), "EEE d MMM yyyy")}${log.dayType === "Work" ? "" : ` — ${log.dayType}`}`;
    if (log.dayType !== "Work") return label;
    return [
      label,
      ...log.ticketUpdates.map((u) => `Ticket ${u.ticket.ticketId} - ${u.ticket.title}${u.ticket.projectName ? ` (${u.ticket.projectName})` : ""} [${TICKET_STATUS_LABELS[u.status]}]${u.description.trim() ? `: ${u.description.trim()}` : ""}`),
      // Context only — the prompt forbids a meetings group.
      ...log.meetings.map((m) => `(Meeting note, context only) ${m.name}: ${m.notes.trim()}`),
      log.learningNotes.trim() ? `Work done:\n${log.learningNotes.trim()}` : "",
    ].filter(Boolean).join("\n");
  });
  return [
    days.join("\n\n"),
    data.completedTodos.length ? `To-dos completed during the sprint:\n${data.completedTodos.map((t) => `- ${t}`).join("\n")}` : "",
    data.overdueTodos.length ? `To-dos overdue / not done at sprint end:\n${data.overdueTodos.map((t) => `- ${t}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}

// ---------------------------------------------------------------------------
// Read / generate
// ---------------------------------------------------------------------------

const SECTION_LINE = /^\s*(?:#{1,6}\s*)?(?:\*\*|__)?\s*(completed this (?:week|sprint)|problems?(?:\s*(?:or|\/|&|and)\s*blockers?)?|blockers?)\s*:?\s*(?:\*\*|__)?\s*:?\s*$/i;

/**
 * Bring a model's reply into the report shape, tolerating the usual drift
 * ("**Completed This Week**", "# Problems/Blockers:", bold group titles, "*" or "•"
 * bullets). Returns the body from "## Completed This Week" on, or null if either
 * section is missing.
 */
export function normalizeReportBody(text: string): string | null {
  const lines = text.split("\n").map((line) => {
    const section = line.match(SECTION_LINE);
    if (section) return /^completed/i.test(section[1]!) ? "## Completed This Week" : "## Problems or Blockers";
    const heading = line.match(/^\s*#{1,6}\s+(.+?)\s*$/);
    if (heading) return `### ${heading[1]!.replace(/^\*\*(.+)\*\*$/, "$1")}`;
    const boldTitle = line.match(/^\s*(?:\*\*|__)(.+?)(?:\*\*|__)\s*:?\s*$/);
    if (boldTitle) return `### ${boldTitle[1]}`;
    return line.replace(/^(\s*)[*•]\s+/, "$1- ");
  });
  const start = lines.indexOf("## Completed This Week");
  if (start === -1 || !lines.includes("## Problems or Blockers")) return null;
  return lines.slice(start).join("\n").trim();
}

function reportHeader(name: string, start: Date, end: Date) {
  return `# ${name} 5-15 Report\n\n(${format(start, "dd-MM-yyyy")} to ${format(end, "dd-MM-yyyy")})`;
}

/** What a report typed by hand starts from: the title, the dates and the two sections. */
export function blankReport(name: string, start: Date, end: Date) {
  return `${reportHeader(name, start, end)}\n\n## Completed This Week\n\n- \n\n## Problems or Blockers\n\n- None.`;
}

export async function getReport(userId: string, start: Date, end: Date) {
  const [report, lastEdit] = await Promise.all([
    prisma.sprintReport.findUnique({ where: { userId_sprintStart_endDate: { userId, sprintStart: storageDay(start), endDate: storageDay(end) } } }),
    prisma.workLog.findFirst({
      where: { userId, date: { gte: storageDay(start), lte: storageDay(end) } },
      orderBy: { updatedAt: "desc" },
      select: { updatedAt: true },
    }),
  ]);
  // Code-built reports from before AI-only (no model) aren't shown.
  const shown = report?.model ? report : null;
  return {
    report: shown,
    // A log in these dates was edited after AI read it.
    stale: Boolean(shown && shown.model !== BY_HAND && lastEdit && lastEdit.updatedAt > shown.generatedAt),
  };
}

/**
 * Save the owner's text of a report: an edit (2026-11-21), or a new report typed by
 * hand (2026-12-17). `editedAt` is set either way, so Write again asks before
 * replacing it. False when the dates haven't started.
 */
export async function saveReport(userId: string, start: Date, end: Date, text: string) {
  const now = new Date();
  if (start > now) return false;
  const range = { sprintStart: storageDay(start), endDate: storageDay(end) };
  const content = text.slice(0, MAX_REPORT_CHARS);
  const edited = await prisma.sprintReport.updateMany({
    where: { userId, ...range, model: { not: null } },
    data: { content, editedAt: now },
  });
  if (edited.count) return true;
  const data = { content, model: BY_HAND, generatedAt: now, editedAt: now };
  await prisma.sprintReport.upsert({ where: { userId_sprintStart_endDate: { userId, ...range } }, create: { userId, ...range, ...data }, update: data });
  return true;
}

export type ReportResult =
  | { ok: true; generatedAt: Date; model: string }
  | { ok: false; reason: AiFailure | "empty"; model?: string };

/**
 * Write the report for these dates with AI and store it. AI only: if it isn't set up,
 * fails, or ignores the format, nothing is stored and the reason comes back.
 */
export async function generateReport(
  userId: string,
  { start, end, name, ticketsEnabled }: { start: Date; end: Date; name: string; ticketsEnabled: boolean },
): Promise<ReportResult> {
  const data = await loadSprintData(userId, start, end, ticketsEnabled);
  if (!data.logs.some((log) => log.dayType === "Work")) return { ok: false, reason: "empty" };

  const config = await getOpenRouterConfig(userId);
  if (!config) return { ok: false, reason: "not_configured" };
  const ai = await openRouterComplete(config, {
    system: REPORT_PROMPT,
    user: sprintAsText(data).slice(0, MAX_INPUT_CHARS),
    maxChars: MAX_REPORT_CHARS,
    maxTokens: 8000,
    accept: normalizeReportBody,
  });
  if (!ai.ok) return ai;
  const body = ai.text;

  const content = `${reportHeader(name, start, end)}\n\n${body}`;
  const range = { sprintStart: storageDay(start), endDate: storageDay(end) };
  const saved = await prisma.sprintReport.upsert({
    where: { userId_sprintStart_endDate: { userId, ...range } },
    create: { userId, ...range, content, model: ai.model },
    update: { content, model: ai.model, generatedAt: new Date(), editedAt: null },
  });
  return { ok: true, generatedAt: saved.generatedAt, model: ai.model };
}
