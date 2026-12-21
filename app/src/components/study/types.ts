/** Client view models for the Study timeline (dates as "YYYY-MM-DD", plain calendar days). */

export type SubjectFields = {
  id: string;
  name: string;
  color: string;
  checkpointLabel: string | null;
  checkpointDate: string | null;
};

export type SubjectSummary = SubjectFields & {
  chapters: Array<{ id: string; title: string; finished: boolean }>;
  pageCount: number;
  resourceCount: number;
};

/** `targetId` is the page's or resource's own id, so the picker can leave linked ones out. */
export type ChapterLink =
  | { id: string; targetId: string; kind: "page"; title: string; where: string; href: string }
  | { id: string; targetId: string; kind: "resource"; title: string; where: string; href: string; external: boolean };

export type ChapterDetail = { id: string; title: string; finished: boolean; links: ChapterLink[] };

export type SubjectDetail = SubjectFields & { chapters: ChapterDetail[] };

/** Something a chapter can link to, shown in the picker. */
export type LinkChoice = { id: string; title: string; where: string };

export type ChapterState = "done" | "now" | "todo";

/** Finished, the first unfinished one (in progress), or not started. */
export function chapterStates(chapters: Array<{ finished: boolean }>): ChapterState[] {
  const current = chapters.findIndex((c) => !c.finished);
  return chapters.map((c, i) => (c.finished ? "done" : i === current ? "now" : "todo"));
}

export const STATE_LABEL: Record<ChapterState, string> = { done: "Finished", now: "In progress", todo: "Not started" };

/** "Tue 22 Dec", with the year when it isn't this year. Read as UTC: it's a calendar day. */
export function formatCheckpoint(day: string): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  const thisYear = date.getUTCFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: thisYear ? undefined : "numeric", timeZone: "UTC" }).format(date);
}

/** "Final exam · Tue 22 Dec", either part alone, or null. */
export function checkpointText(subject: Pick<SubjectFields, "checkpointLabel" | "checkpointDate">): string | null {
  const parts = [subject.checkpointLabel, subject.checkpointDate ? formatCheckpoint(subject.checkpointDate) : null].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
