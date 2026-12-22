import "server-only";

import type { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import { CONTRIBUTION_STEP_KEYS, type ContributionProgress, type ContributionStep, type IssueState } from "@/lib/contribution-steps";
import { rowFromWriteUp } from "@/lib/contribution-writeup";
import { prisma } from "@/lib/prisma";
import type { createContributionSchema, macCheckSchema, updateContributionSchema } from "@/lib/validation";

/**
 * Contributions: open-source fixes and how far each has got. Same isolation rule
 * as everywhere: userId in every WHERE, single-row writes via updateMany.
 */

const STEP_COLUMN = { fixed: "fixedAt", pushed: "pushedAt", opened: "openedAt", commented: "commentedAt", replied: "repliedAt", merged: "mergedAt" } as const satisfies Record<ContributionStep, string>;

const ROW_SELECT = {
  id: true, module: true, project: true, title: true, issueNumber: true, issueUrl: true, mergeRequest: true, branch: true,
  fixedAt: true, pushedAt: true, openedAt: true, commentedAt: true, mergedAt: true, closedAt: true, uncommitted: true, unpushed: true,
  repliedAt: true, repliedBy: true, replyText: true, answeredAt: true, issueState: true, reportedAt: true,
} as const satisfies Prisma.ContributionSelect;

const DETAIL_SELECT = {
  ...ROW_SELECT, problem: true, commentDraft: true, commitMessage: true, notes: true, writeUp: true, folder: true, macSeenAt: true,
} as const satisfies Prisma.ContributionSelect;

export type ContributionRow = ContributionProgress & {
  id: string;
  module: string;
  title: string;
  issueNumber: number | null;
  issueUrl: string | null;
  mergeRequest: number | null;
  mergeRequestUrl: string | null;
  branch: string | null;
  /** When it was merged or closed (ISO). */
  doneAt: string | null;
};

export type ContributionDetail = ContributionRow & {
  problem: string;
  commentDraft: string;
  commitMessage: string;
  notes: string;
  /** This issue's part of docs/issues.md, or "". */
  writeUp: string;
  folder: string | null;
  /** The Mac check keeps folder and branch for this one. */
  fromMac: boolean;
};

function toRow(row: Prisma.ContributionGetPayload<{ select: typeof ROW_SELECT }>): ContributionRow {
  return {
    id: row.id,
    module: row.module,
    title: row.title,
    issueNumber: row.issueNumber,
    issueUrl: row.issueUrl,
    mergeRequest: row.mergeRequest,
    mergeRequestUrl: row.mergeRequest && row.project ? `https://git.drupalcode.org/project/${row.project}/-/merge_requests/${row.mergeRequest}` : null,
    branch: row.branch,
    doneAt: (row.mergedAt ?? row.closedAt)?.toISOString() ?? null,
    steps: Object.fromEntries(CONTRIBUTION_STEP_KEYS.map((key) => [key, row[STEP_COLUMN[key]] !== null])) as ContributionRow["steps"],
    dates: Object.fromEntries(CONTRIBUTION_STEP_KEYS.map((key) => [key, row[STEP_COLUMN[key]]?.toISOString() ?? null])) as ContributionRow["dates"],
    closed: row.closedAt !== null,
    reportedAt: row.reportedAt?.toISOString() ?? null,
    uncommitted: row.uncommitted,
    unpushed: row.unpushed,
    reply: row.repliedAt && {
      by: row.repliedBy,
      text: row.replyText,
      at: row.repliedAt.toISOString(),
      open: !row.answeredAt || row.repliedAt > row.answeredAt,
    },
    issueState: row.issueState as IssueState | null,
  };
}

/** Open ones first, newest first; merged and closed ones after them. */
export async function listContributions(userId: string): Promise<ContributionRow[]> {
  const rows = await prisma.contribution.findMany({ where: { userId, removedAt: null }, select: ROW_SELECT, orderBy: [{ createdAt: "desc" }, { id: "asc" }] });
  const isDone = (row: (typeof rows)[number]) => Number(row.mergedAt !== null || row.closedAt !== null);
  return rows.sort((a, b) => isDone(a) - isDone(b)).map(toRow);
}

export async function getContribution(userId: string, id: string): Promise<ContributionDetail | null> {
  const row = await prisma.contribution.findFirst({ where: { id, userId, removedAt: null }, select: DETAIL_SELECT });
  if (!row) return null;
  const { problem, commentDraft, commitMessage, notes, writeUp, folder, macSeenAt } = row;
  return { ...toRow(row), problem, commentDraft, commitMessage, notes, writeUp, folder, fromMac: macSeenAt !== null };
}

/** The row for one issue. GitLab numbers issues per project, so the project counts too where both are known. */
function rowOf<T extends { project: string | null; issueNumber: number | null }>(rows: T[], issueNumber: number, project: string | null): T | undefined {
  const same = rows.filter((row) => row.issueNumber === issueNumber);
  return same.find((row) => row.project === project) ?? same.find((row) => !row.project || !project);
}

/** Whether another of the user's contributions has this issue. A removed one gives its number up. */
async function issueTaken(userId: string, issue: { number: number; project: string | null }, exceptId?: string) {
  const where = { userId, issueNumber: issue.number, ...(issue.project ? { OR: [{ project: issue.project }, { project: null }] } : {}) };
  await prisma.contribution.deleteMany({ where: { ...where, removedAt: { not: null } } });
  return (await prisma.contribution.count({ where: { ...where, id: { not: exceptId } } })) > 0;
}

/** Null when the issue is already in the table. */
export async function createContribution(userId: string, input: z.output<typeof createContributionSchema>) {
  const { issue, steps, ...fields } = input;
  if (issue && (await issueTaken(userId, issue))) return null;
  const now = new Date();
  return prisma.contribution.create({
    data: {
      ...fields,
      userId,
      issueNumber: issue?.number,
      issueUrl: issue?.url,
      project: issue?.project,
      ...Object.fromEntries(steps.map((step) => [STEP_COLUMN[step], now])),
    },
    select: { id: true },
  });
}

/**
 * Saves the Edit popup. Only the steps the user changed come in, so a tick the
 * Mac check made meanwhile stays. Turning a step off holds it: the next check
 * doesn't turn it on again.
 */
export async function updateContribution(userId: string, input: z.output<typeof updateContributionSchema>): Promise<"saved" | "missing" | "taken"> {
  const { contributionId, issue, steps, closed, ...fields } = input;
  const where = { id: contributionId, userId, removedAt: null };
  const row = await prisma.contribution.findFirst({ where, select: { heldSteps: true, closedAt: true } });
  if (!row) return "missing";
  if (issue && (await issueTaken(userId, issue, contributionId))) return "taken";

  const now = new Date();
  const changed = CONTRIBUTION_STEP_KEYS.filter((key) => steps[key] !== undefined);
  const result = await prisma.contribution.updateMany({
    where,
    data: {
      ...fields,
      issueNumber: issue?.number ?? null,
      issueUrl: issue?.url ?? null,
      ...(issue?.project ? { project: issue.project } : {}),
      ...Object.fromEntries(changed.map((key) => [STEP_COLUMN[key], steps[key] ? now : null])),
      heldSteps: [...row.heldSteps.filter((key) => !changed.some((step) => step === key)), ...changed.filter((key) => !steps[key])],
      closedAt: closed ? row.closedAt ?? now : null,
    },
  });
  return result.count ? "saved" : "missing";
}

/** Deletes it. One with an issue number leaves an empty marker, or the Mac check would add it back. */
export async function removeContribution(userId: string, id: string) {
  const gone = await prisma.contribution.deleteMany({ where: { id, userId, removedAt: null, issueNumber: null } });
  if (gone.count) return true;
  const marked = await prisma.contribution.updateMany({
    where: { id, userId, removedAt: null },
    data: { removedAt: new Date(), problem: "", commentDraft: "", commitMessage: "", notes: "", writeUp: "", folder: null, branch: null },
  });
  return marked.count > 0;
}

const moduleName = (project: string) => project.split("_").filter(Boolean).map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");

/**
 * One report from the Mac. It adds rows and ticks, and never takes a tick away
 * or touches what the user wrote. Git can't see the steps after the push:
 * those come from drupal.org or the user.
 */
export async function applyMacCheck(userId: string, reports: z.output<typeof macCheckSchema>["contributions"]) {
  const now = new Date();
  const issueNumbers = reports.map((report) => report.issueNumber);
  const rows = await prisma.contribution.findMany({
    where: { userId, issueNumber: { in: issueNumbers } },
    select: { id: true, issueNumber: true, project: true, title: true, commitMessage: true, fixedAt: true, pushedAt: true, heldSteps: true, removedAt: true },
  });
  const created: Prisma.ContributionCreateManyInput[] = [];
  const updates: Prisma.PrismaPromise<unknown>[] = [];

  for (const report of reports) {
    const { issueNumber, project, branch, folder, uncommitted, unpushed } = report;
    const fixed = report.fixed || report.pushed;
    const found = rowOf(rows, issueNumber, project);
    const untitled = `Issue #${issueNumber}`; // until there's a commit to name it
    const seen = { branch, folder, uncommitted, unpushed, macSeenAt: now };

    if (!found) {
      if (!fixed) continue; // only checked out, nothing done yet
      created.push({
          ...seen,
          userId,
          issueNumber,
          project,
          module: moduleName(project),
          title: report.title || untitled,
          issueUrl: `https://www.drupal.org/project/${project}/issues/${issueNumber}`,
          commitMessage: report.commitMessage,
          fixedAt: now,
          pushedAt: report.pushed ? now : null,
      });
      continue;
    }
    if (found.removedAt) continue;
    const tick = (step: "fixed" | "pushed", done: boolean) => done && !found[STEP_COLUMN[step]] && !found.heldSteps.includes(step);
    updates.push(prisma.contribution.updateMany({
      where: { id: found.id, userId },
      data: {
        ...seen,
        project: found.project ?? project,
        ...(found.title === untitled && report.title ? { title: report.title } : {}),
        ...(found.commitMessage ? {} : { commitMessage: report.commitMessage }),
        ...(tick("fixed", fixed) ? { fixedAt: now } : {}),
        ...(tick("pushed", report.pushed) ? { pushedAt: now } : {}),
      },
    }));
  }
  if (updates.length) await prisma.$transaction(updates);
  // skipDuplicates: two checks at once
  const added = created.length ? (await prisma.contribution.createMany({ data: created, skipDuplicates: true })).count : 0;

  // A branch that's gone from the Mac has nothing left to push.
  await prisma.contribution.updateMany({
    where: { userId, macSeenAt: { not: null }, issueNumber: { notIn: issueNumbers }, OR: [{ uncommitted: { gt: 0 } }, { unpushed: { gt: 0 } }] },
    data: { uncommitted: 0, unpushed: 0 },
  });
  return { added, checked: reports.length };
}

/**
 * What docs/issues.md on the Mac says about each issue. The file is the original:
 * its part is saved as written and replaces the last one, and an issue taken out
 * of the file loses its write-up. An issue that isn't in the table yet is added;
 * one already there keeps its steps and the user's own text.
 */
export async function applyWriteUps(userId: string, writeUps: NonNullable<z.output<typeof macCheckSchema>["writeUps"]>) {
  const now = new Date();
  const issueNumbers = writeUps.map((item) => item.issueNumber);
  const rows = await prisma.contribution.findMany({ where: { userId, issueNumber: { in: issueNumbers } }, select: { id: true, project: true, issueNumber: true, writeUp: true, removedAt: true } });
  const created: Prisma.ContributionCreateManyInput[] = [];
  const updates: Prisma.PrismaPromise<unknown>[] = [
    prisma.contribution.updateMany({ where: { userId, writeUp: { not: "" }, OR: [{ issueNumber: null }, { issueNumber: { notIn: issueNumbers } }] }, data: { writeUp: "" } }),
  ];

  for (const { issueNumber, text } of writeUps) {
    const row = rowFromWriteUp(text);
    const found = rowOf(rows, issueNumber, row?.project ?? null);
    if (found) {
      if (!found.removedAt && found.writeUp !== text) updates.push(prisma.contribution.updateMany({ where: { id: found.id, userId }, data: { writeUp: text } }));
      continue;
    }
    if (!row) continue;
    const { module, title, pushed, date, ...fields } = row;
    created.push({
      ...fields,
      userId,
      issueNumber,
      module: module ?? moduleName(row.project),
      title: title ?? `Issue #${issueNumber}`,
      writeUp: text,
      fixedAt: date ?? now,
      pushedAt: pushed ? date ?? now : null,
    });
  }
  await prisma.$transaction(updates);
  return created.length ? (await prisma.contribution.createMany({ data: created, skipDuplicates: true })).count : 0;
}

/** One of the user's merge requests, as lib/drupal-check.ts reads it. */
export type MergeRequestFact = {
  project: string;
  number: number;
  issueNumber: number | null;
  state: "opened" | "merged" | "closed";
  title: string;
  commitMessage: string;
  branch: string;
  createdAt: Date;
  updatedAt: Date;
  mergedAt: Date | null;
  closedAt: Date | null;
};

/** An issue the user opened, as lib/drupal-check.ts reads it. */
export type IssueFact = {
  project: string;
  number: number;
  title: string;
  url: string;
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
  /** The user's first comment on it. */
  commentedAt: Date | null;
};

/**
 * What drupal.org shows: adds merge requests and the user's own issues the table
 * doesn't have yet, and fills in the steps. Like the Mac check it never takes a step away, and leaves
 * removed rows and text the user wrote. Steps the user turned off stay off too,
 * unless `restore`: they pressed Refresh, so what drupal.org shows counts.
 * `comments` is when the user first commented, by issue number.
 */
export async function applyDrupalCheck(userId: string, mergeRequests: MergeRequestFact[], issues: IssueFact[], comments: Map<number, Date>, restore = false) {
  const rows = await prisma.contribution.findMany({
    where: { userId },
    select: {
      id: true, project: true, issueNumber: true, mergeRequest: true, branch: true, commitMessage: true, heldSteps: true, removedAt: true,
      reportedAt: true, fixedAt: true, pushedAt: true, openedAt: true, commentedAt: true, repliedAt: true, mergedAt: true, closedAt: true,
    },
  });
  const matched = new Map<string, MergeRequestFact>();
  const reported = new Map<string, IssueFact>();
  const created: Prisma.ContributionCreateManyInput[] = [];

  for (const mr of mergeRequests) {
    const found = (mr.issueNumber !== null && rowOf(rows, mr.issueNumber, mr.project)) || rows.find((row) => row.project === mr.project && row.mergeRequest === mr.number);
    if (found) { matched.set(found.id, mr); continue; }
    created.push({
        userId,
        module: moduleName(mr.project),
        project: mr.project,
        title: mr.title,
        issueNumber: mr.issueNumber,
        issueUrl: mr.issueNumber ? `https://www.drupal.org/project/${mr.project}/issues/${mr.issueNumber}` : null,
        mergeRequest: mr.number,
        branch: mr.branch,
        commitMessage: mr.commitMessage,
        fixedAt: mr.createdAt,
        pushedAt: mr.createdAt,
        openedAt: mr.createdAt,
        commentedAt: (mr.issueNumber && comments.get(mr.issueNumber)) || null,
        mergedAt: mr.mergedAt,
        closedAt: mr.closedAt,
        createdAt: mr.createdAt,
    });
  }
  for (const issue of issues) {
    const found = rowOf(rows, issue.number, issue.project);
    if (found) { reported.set(found.id, issue); continue; }
    // The user's fix for it was just added above.
    const fix = created.find((row) => row.project === issue.project && row.issueNumber === issue.number);
    if (fix) { fix.reportedAt = issue.createdAt; continue; }
    created.push({
        userId,
        module: moduleName(issue.project),
        project: issue.project,
        title: issue.title,
        issueNumber: issue.number,
        issueUrl: issue.url,
        reportedAt: issue.createdAt,
        commentedAt: issue.commentedAt,
        closedAt: issue.closedAt,
        createdAt: issue.createdAt,
    });
  }
  if (created.length) await prisma.contribution.createMany({ data: created, skipDuplicates: true });

  const updates: Prisma.PrismaPromise<unknown>[] = [];
  for (const row of rows) {
    if (row.removedAt) continue;
    const mr = matched.get(row.id);
    const issue = reported.get(row.id);
    const when: Partial<Record<ContributionStep, Date | null | undefined>> = {
      // A merge request can't exist without a pushed fix.
      fixed: mr?.createdAt, pushed: mr?.createdAt, opened: mr?.createdAt, merged: mr?.mergedAt,
      commented: issue?.commentedAt ?? (row.issueNumber ? comments.get(row.issueNumber) : null),
    };
    const data: Prisma.ContributionUpdateManyMutationInput = {};
    for (const step of CONTRIBUTION_STEP_KEYS) {
      const date = when[step];
      const saved = row[STEP_COLUMN[step]];
      if (date && !saved && (restore || !row.heldSteps.includes(step))) data[STEP_COLUMN[step]] = date;
      // A tick is dated when it was made (the Mac check, Edit); drupal.org knows the real day.
      const exact = step === "opened" || step === "merged";
      if (date && saved && (date < saved || (exact && date.getTime() !== saved.getTime()))) data[STEP_COLUMN[step]] = date;
    }
    const held = row.heldSteps.filter((key) => !CONTRIBUTION_STEP_KEYS.some((step) => step === key && data[STEP_COLUMN[step]]));
    if (held.length < row.heldSteps.length) data.heldSteps = held;
    if (mr) {
      if (row.mergeRequest !== mr.number) data.mergeRequest = mr.number;
      if (!row.project) data.project = mr.project;
      if (!row.branch) data.branch = mr.branch;
      if (!row.commitMessage) data.commitMessage = mr.commitMessage;
      if (mr.state === "closed" && !row.closedAt) data.closedAt = mr.closedAt ?? mr.updatedAt;
      // Opened again since it was closed.
      if (mr.state !== "closed" && row.closedAt && mr.updatedAt > row.closedAt) data.closedAt = null;
    }
    if (issue) {
      if (!row.reportedAt) data.reportedAt = issue.createdAt;
      if (!row.project) data.project = issue.project;
      // A fix ends with its merge request; without one, the issue's own end counts.
      if (!mr && !row.fixedAt) {
        if (issue.closedAt && !row.closedAt) data.closedAt = issue.closedAt;
        if (!issue.closedAt && row.closedAt && issue.updatedAt > row.closedAt) data.closedAt = null;
      }
    }
    if (Object.keys(data).length) updates.push(prisma.contribution.updateMany({ where: { id: row.id, userId }, data }));
  }
  if (updates.length) await prisma.$transaction(updates); // one round trip, not one per row
}

/** What happened on one issue and its merge request, as lib/drupal-check.ts reads it. */
export type ActivityFact = {
  reply: { by: string; at: Date; text: string } | null;
  /** The user's own newest comment or push. */
  answeredAt: Date | null;
  issueState: IssueState | null;
  /** The first commit on the merge request, and the user's first comment on the issue. */
  fixedAt: Date | null;
  commentedAt: Date | null;
  /** The issue's problem with what the merge request says about the fix, and that first comment's text. */
  problem: string;
  comment: string;
};

const RECENT = 30 * 24 * 60 * 60 * 1000;

/** The ones worth reading replies for: open, done in the last month, or still without a problem text. */
export function listFollowed(userId: string) {
  const since = new Date(Date.now() - RECENT);
  return prisma.contribution.findMany({
    where: {
      userId, removedAt: null, project: { not: null }, issueNumber: { not: null },
      OR: [
        { problem: "" },
        { AND: [{ OR: [{ mergedAt: null }, { mergedAt: { gt: since } }] }, { OR: [{ closedAt: null }, { closedAt: { gt: since } }] }] },
      ],
    },
    select: { id: true, project: true, issueNumber: true, mergeRequest: true, reportedAt: true, fixedAt: true },
    orderBy: { createdAt: "desc" },
    take: 40,
  });
}

/** Keeps the newest reply and what the issue says. "Got a reply" stays off when the user turned it off, unless `restore`. */
export async function applyActivity(userId: string, id: string, { reply, answeredAt, issueState, fixedAt, commentedAt, problem, comment }: ActivityFact, restore = false) {
  const mine = { id, userId, removedAt: null };
  // Only an empty text is filled in, and only a date that was too late is moved back.
  if (problem) await prisma.contribution.updateMany({ where: { ...mine, problem: "" }, data: { problem } });
  if (comment) await prisma.contribution.updateMany({ where: { ...mine, commentDraft: "" }, data: { commentDraft: comment } });
  if (fixedAt) await prisma.contribution.updateMany({ where: { ...mine, fixedAt: { gt: fixedAt } }, data: { fixedAt } });
  if (commentedAt) await prisma.contribution.updateMany({ where: { ...mine, commentedAt: { gt: commentedAt } }, data: { commentedAt } });
  await prisma.contribution.updateMany({ where: { id, userId, removedAt: null }, data: { issueState, ...(answeredAt ? { answeredAt } : {}) } });
  if (!reply) return;
  if (restore) {
    const row = await prisma.contribution.findFirst({ where: { id, userId }, select: { heldSteps: true } });
    if (row?.heldSteps.includes("replied")) await prisma.contribution.updateMany({ where: { id, userId }, data: { heldSteps: row.heldSteps.filter((step) => step !== "replied") } });
  }
  await prisma.contribution.updateMany({
    where: { id, userId, removedAt: null, NOT: { heldSteps: { has: "replied" } } },
    data: { repliedAt: reply.at, repliedBy: reply.by, replyText: reply.text },
  });
}
