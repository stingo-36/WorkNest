import "server-only";

import { z } from "zod";

import type { IssueState } from "@/lib/contribution-steps";
import { applyActivity, applyDrupalCheck, listFollowed, type ActivityFact, type IssueFact, type MergeRequestFact } from "@/lib/contributions";
import { prisma } from "@/lib/prisma";

/**
 * Fills in what the Mac can't see: which of the user's drupal.org merge requests
 * are open, merged or closed, which issues they opened, whether they commented, and who
 * replied. Reads public pages
 * only, with no login: nothing but the username is sent.
 *
 * Issues live in two places while drupal.org moves them to GitLab, so comments
 * come from both.
 */

const GITLAB = "https://git.drupalcode.org/api/v4";
const DRUPAL = "https://www.drupal.org/api-d7";

const date = z.string().transform((value) => new Date(value));
const mergeRequestsSchema = z.array(
  z.object({
    iid: z.number().int(),
    state: z.string(),
    title: z.string(),
    source_branch: z.string(),
    created_at: date,
    updated_at: date,
    merged_at: date.nullable(),
    closed_at: date.nullable(),
    author: z.object({ username: z.string() }),
    references: z.object({ full: z.string() }),
  }),
);
const issuesSchema = z.array(
  z.object({
    iid: z.number().int(),
    project_id: z.number().int(),
    title: z.string(),
    web_url: z.url({ protocol: /^https$/ }),
    created_at: date,
    updated_at: date,
    closed_at: date.nullable(),
    references: z.object({ full: z.string() }),
  }),
);
const usersSchema = z.array(z.object({ id: z.number().int(), username: z.string() }));
const eventsSchema = z.array(z.object({ project_id: z.number().int().nullish(), note: z.object({ body: z.string(), created_at: date, noteable_type: z.string().nullable(), noteable_iid: z.number().int().nullish() }).nullish() }));
const drupalUsersSchema = z.object({ list: z.array(z.object({ uid: z.string() })) });
// An empty body comes as [] instead of an object.
const commentsSchema = z.object({ list: z.array(z.object({ node: z.object({ id: z.string() }), created: z.string(), comment_body: z.object({ value: z.string() }).nullish().catch(null) })) });

async function read<T>(schema: z.ZodType<T>, url: string): Promise<T> {
  // drupal.org's API is cached for 15 minutes and answers 412 to unknown parameters. A leading
  // `limit` that differs every time skips the cached copy; a later `limit` still wins, and
  // GitLab ignores it.
  const response = await fetch((url.includes("?") ? url.replace("?", `?limit=${Date.now()}&`) : `${url}?limit=${Date.now()}`), { cache: "no-store", headers: { Accept: "application/json", "User-Agent": "WorkNest" }, signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return schema.parse(await response.json());
}

const query = (values: Record<string, string>) => new URLSearchParams(values).toString();

/** Issue number in a branch or title: "3575564-select-arrow", "Issue #3575564: …". */
const issueIn = (text: string) => { const found = /(?:^|\D)(\d{6,9})(?:\D|$)/.exec(text)?.[1]; return found ? Number(found) : null; };

/** "Issue #123: Fix it" or "fix: #123 Fix it" → "Fix it" (as public/mac-check.mjs). */
const plainTitle = (title: string) => title.replace(/^(?:issue|[a-z]+(?:\([^)]*\))?:)?\s*#\d+\s*(?:by [^:]+)?[:,-]?\s*/i, "").slice(0, 300) || title.slice(0, 300);

async function readMergeRequests(username: string): Promise<MergeRequestFact[]> {
  const list = await read(mergeRequestsSchema, `${GITLAB}/merge_requests?${query({ scope: "all", state: "all", author_username: username, per_page: "100" })}`);
  const facts = list.flatMap((mr): MergeRequestFact[] => {
    const project = /^project\/([a-z0-9_]+)!/.exec(mr.references.full)?.[1];
    if (!project) return []; // not a drupal.org project
    return [{
      project,
      number: mr.iid,
      issueNumber: issueIn(mr.source_branch) ?? issueIn(mr.title),
      state: mr.state === "merged" || mr.state === "closed" ? mr.state : "opened",
      title: plainTitle(mr.title),
      commitMessage: mr.title,
      branch: mr.source_branch,
      createdAt: mr.created_at,
      updatedAt: mr.updated_at,
      mergedAt: mr.merged_at,
      closedAt: mr.closed_at,
    }];
  });
  // Two for one issue: the merged one counts, else the open one, else the newest.
  const rank = { merged: 0, opened: 1, closed: 2 };
  facts.sort((a, b) => rank[a.state] - rank[b.state] || b.createdAt.getTime() - a.createdAt.getTime());
  return facts.filter((fact, index) => fact.issueNumber === null || facts.findIndex((other) => other.issueNumber === fact.issueNumber) === index);
}

type GitlabComment = { projectId: number | null; issue: number; at: Date };

/** The issues the user opened. Comments on them count by project too, since GitLab numbers issues per project. */
async function readIssues(username: string, comments: GitlabComment[]): Promise<IssueFact[]> {
  const list = await read(issuesSchema, `${GITLAB}/issues?${query({ scope: "all", state: "all", author_username: username, per_page: "100" })}`);
  return list.flatMap((issue): IssueFact[] => {
    const project = /^project\/([a-z0-9_]+)#/.exec(issue.references.full)?.[1];
    if (!project) return []; // not a drupal.org project
    const said = comments.filter((comment) => comment.projectId === issue.project_id && comment.issue === issue.iid).map(({ at }) => at.getTime());
    return [{
      project,
      number: issue.iid,
      title: issue.title.slice(0, 300),
      url: issue.web_url,
      createdAt: issue.created_at,
      updatedAt: issue.updated_at,
      closedAt: issue.closed_at,
      commentedAt: said.length ? new Date(Math.min(...said)) : null,
    }];
  });
}

/** Comments still on drupal.org. It also posts some by itself in the user's name, and status changes with no text. */
async function readDrupalComments(username: string): Promise<Array<[number, Date]>> {
  const uid = (await read(drupalUsersSchema, `${DRUPAL}/user.json?${query({ name: username })}`)).list[0]?.uid;
  if (!uid) return [];
  const { list } = await read(commentsSchema, `${DRUPAL}/comment.json?${query({ author: uid, limit: "100", sort: "created", direction: "DESC" })}`);
  return list.flatMap((comment): Array<[number, Date]> => {
    const text = (comment.comment_body?.value ?? "").replace(/<[^>]*>/g, "").trim();
    const automatic = text.startsWith(`${username} `) && /^(made their first commit|created an issue|opened merge request|changed the visibility|committed)/.test(text.slice(username.length + 1));
    return text && !automatic ? [[Number(comment.node.id), new Date(Number(comment.created) * 1000)]] : [];
  });
}

/** Comments on issues that moved to GitLab. Label changes are notes too, and so are the old comments it copied. */
async function readGitlabComments(username: string): Promise<GitlabComment[]> {
  const user = (await read(usersSchema, `${GITLAB}/users?${query({ username })}`))[0];
  if (!user) return [];
  const events = await read(eventsSchema, `${GITLAB}/users/${user.id}/events?${query({ action: "commented", per_page: "100" })}`);
  return events.flatMap(({ project_id, note }): GitlabComment[] => {
    if (!note?.noteable_iid || !["Issue", "WorkItem"].includes(note.noteable_type ?? "")) return [];
    const body = note.body.trim();
    return /^(\*Updated the labels|<!-- Migrated|~\S*$|\/\w+)/.test(body) ? [] : [{ projectId: project_id ?? null, issue: note.noteable_iid, at: note.created_at }];
  });
}

const threadSchema = z.object({ list: z.array(z.object({ name: z.string().nullish(), created: z.string(), comment_body: z.object({ value: z.string() }).nullish().catch(null) })) });
const nodeSchema = z.object({ list: z.array(z.object({ url: z.string(), field_issue_status: z.string().nullish(), body: z.object({ value: z.string() }).nullish().catch(null) })) });
const notesSchema = z.object({ nodes: z.array(z.object({ createdAt: date, system: z.boolean(), body: z.string(), author: z.object({ username: z.string() }).nullable() })) });
const activitySchema = z.object({
  data: z.object({
    project: z.object({
      issue: z.object({ createdAt: date, author: z.object({ username: z.string() }).nullable(), description: z.string().nullish(), state: z.string(), labels: z.object({ nodes: z.array(z.object({ title: z.string() })) }), notes: notesSchema }).nullish(),
      mergeRequest: z.object({ createdAt: date, title: z.string(), description: z.string().nullish(), commits: z.object({ nodes: z.array(z.object({ authoredDate: date.nullish() })) }).nullish(), notes: notesSchema }).nullish(),
    }).nullable(),
  }),
});

// GitLab's REST notes need a login; the same notes are public here.
const ACTIVITY = `query($path: ID!, $issue: String!, $mr: String!) { project(fullPath: $path) {
  issue(iid: $issue) { createdAt author { username } description state labels { nodes { title } } notes(last: 50) { nodes { createdAt system body author { username } } } }
  mergeRequest(iid: $mr) { createdAt title description commits(last: 100) { nodes { authoredDate } } notes(last: 50) { nodes { createdAt system body author { username } } } }
} }`;

/** drupal.org's status numbers. 8 (needs review) and 1 (active) don't change whose turn it is. */
const NODE_STATE: Record<string, IssueState> = { 13: "work", 14: "ready", 2: "closed", 3: "closed", 5: "closed", 6: "closed", 7: "closed", 15: "closed", 17: "closed", 18: "closed" };

const BOTS = new Set(["System Message", "System_Message", "drupalbot"]);

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", "#039": "'", nbsp: " " };

/** A comment as plain text, without the parts it quotes. */
const plainText = (body: string, max = 1_000) => body
  .replace(/<blockquote[\s\S]*?<\/blockquote>/gi, "")
  .replace(/<!--[\s\S]*?-->/g, "")
  .replace(/<(?:br|\/p|\/li)\b[^>]*>/gi, "\n")
  .replace(/<[^>]*>/g, "")
  .replace(/&(amp|lt|gt|quot|#0?39|nbsp);/g, (_, name: string) => ENTITIES[name]!)
  .replace(/^>.*$/gm, "")
  .replace(/\n{3,}/g, "\n\n")
  .trim()
  .slice(0, max);

/** "Problem/Motivation" of an issue, up to its next heading (steps to reproduce, remaining tasks…). */
function problemOf(body: string) {
  const start = /<h\d[^>]*>\s*Problem[^<]*<\/h\d>/i.exec(body);
  const rest = start ? body.slice(start.index + start[0].length) : body.replace(/^>>>[\s\S]*?\n>>>/, "");
  return plainText(rest.split(/<h\d\b/i)[0]!, 2_000);
}

/** What a merge request says about the fix, without "Closes #123", issue links and commit trailers. */
const fixOf = (description: string) => plainText(description
  .replace(/^\s*(?:(?:closes|fixes|issue:?|related to)\s+(?:#\d+|https?:\/\/\S+)\.?|(?:co-)?authored-by:.*)\s*$/gim, "")
  .replace(/^#{1,6}\s+/gm, ""), 3_000);

/** Both as one text. A description with its own "Problem" part says it all; without one, the title names the fix. */
function problemAndFix(issue: string, mergeRequest: { title: string; description?: string | null } | null | undefined) {
  const fix = mergeRequest ? fixOf(mergeRequest.description ?? "") || plainTitle(mergeRequest.title) : "";
  if (/^problem\b/im.test(fix)) return fix;
  const problem = problemOf(issue);
  return [problem && `Problem\n${problem}`, fix && `Fix\n${fix}`].filter(Boolean).join("\n\n");
}

/** An issue with no fix, as its author wrote it: Markdown, or HTML when it came from drupal.org. */
const issueText = (body: string) => (/<(?:p|h\d)\b/i.test(body) ? plainText(body, 5_000) : body.replace(/<!--[\s\S]*?-->/g, "").trim().slice(0, 5_000));

type Said = { by: string; at: Date; text: string; onIssue: boolean };

/** Who said what on one issue and its merge request, and what state the issue is in. */
async function readActivity(username: string, row: { project: string; issueNumber: number; mergeRequest: number | null; issueOnly: boolean }): Promise<ActivityFact> {
  const [response, nodes] = await Promise.all([fetch("https://git.drupalcode.org/api/graphql", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "User-Agent": "WorkNest" },
    body: JSON.stringify({ query: ACTIVITY, variables: { path: `project/${row.project}`, issue: String(row.issueNumber), mr: String(row.mergeRequest ?? 0) } }),
    signal: AbortSignal.timeout(15_000),
  }), read(nodeSchema, `${DRUPAL}/node.json?${query({ nid: String(row.issueNumber) })}`)]);
  if (!response.ok) throw new Error(`git.drupalcode.org answered ${response.status}`);
  const { issue, mergeRequest } = activitySchema.parse(await response.json()).data.project ?? {};

  // An issue that moved keeps its old comments on drupal.org too, with their real dates. One opened
  // on GitLab was never there, and the same number can be another module's issue.
  const node = nodes.list[0];
  if (!issue && !node) throw new Error("drupal.org doesn't have this issue");
  const thread = !issue || node?.url.includes(`/project/${row.project}/issues/`)
    ? await read(threadSchema, `${DRUPAL}/comment.json?${query({ node: String(row.issueNumber), limit: "50", sort: "created", direction: "DESC" })}`)
    : { list: [] };
  const old = thread.list.map((comment): Said => ({ by: comment.name ?? "", at: new Date(Number(comment.created) * 1000), text: plainText(comment.comment_body?.value ?? "", 5_000), onIssue: true }))
    .filter(({ by, text }) => !(text.startsWith(`${by} `) && /^(made their first commit|created an issue|opened merge request|changed the visibility|committed)/.test(text.slice(by.length + 1))));
  const notes = [...(issue?.notes.nodes ?? []).map((note) => ({ ...note, onIssue: true })), ...(mergeRequest?.notes.nodes ?? []).map((note) => ({ ...note, onIssue: false }))];
  const recent = notes.filter((note) => !note.system && !/^\s*(\*Updated the labels|<!-- Migrated|~\S*$|\/\w+)/.test(note.body))
    .map((note): Said => ({ by: note.author?.username ?? "", at: note.createdAt, text: plainText(note.body, 5_000), onIssue: note.onIssue }));

  const said = [...old, ...recent].sort((a, b) => b.at.getTime() - a.at.getTime());
  const isMe = (name: string | undefined) => name?.toLowerCase() === username.toLowerCase();
  const mine = said.filter(({ by }) => isMe(by)).map(({ at }) => at.getTime());
  const pushes = notes.filter((note) => note.system && isMe(note.author?.username) && /^added \d+ commit/.test(note.body)).map((note) => note.createdAt.getTime());
  const opened = [...(mergeRequest ? [mergeRequest.createdAt.getTime()] : []), ...(issue && isMe(issue.author?.username) ? [issue.createdAt.getTime()] : [])];
  // Only what came after the user joined in is a reply to them.
  const joined = Math.min(...mine, ...opened);
  const reply = said.find(({ by, at, text }) => by && text && !isMe(by) && !BOTS.has(by) && at.getTime() > joined) ?? null;
  const acted = [...mine, ...pushes, ...opened];

  // Their first words on the issue itself, not on the merge request.
  const first = said.findLast(({ by, text, onIssue }) => onIssue && isMe(by) && text);
  const commits = (mergeRequest?.commits?.nodes ?? []).flatMap(({ authoredDate }) => (authoredDate ? [authoredDate.getTime()] : []));

  let about = issue?.description ?? "";
  let issueState: IssueState | null = null;
  if (issue) {
    const state = issue.labels.nodes.map(({ title }) => /^state::(.+)$/.exec(title)?.[1]?.toLowerCase()).find(Boolean) ?? "";
    issueState = issue.state === "closed" ? "closed" : state === "needswork" ? "work" : state === "rtbc" ? "ready" : null;
  } else {
    const status = node?.field_issue_status;
    issueState = (status && NODE_STATE[status]) || null;
    about = node?.body?.value ?? "";
  }
  return {
    reply: reply && { by: reply.by, at: reply.at, text: reply.text.slice(0, 1_000) },
    answeredAt: acted.length ? new Date(Math.max(...acted)) : null,
    issueState,
    fixedAt: commits.length ? new Date(Math.min(...commits)) : null,
    commentedAt: first?.at ?? null,
    problem: row.issueOnly ? issueText(about) : problemAndFix(about, mergeRequest),
    comment: first?.text ?? "",
  };
}

/** Replies are extra too: an issue that can't be read keeps what it had. A few at a time, to go easy on drupal.org. */
async function checkActivity(userId: string, username: string, restore: boolean) {
  const rows = await listFollowed(userId);
  for (let start = 0; start < rows.length; start += 4) {
    await Promise.all(rows.slice(start, start + 4).map(async (row) => {
      try {
        await applyActivity(userId, row.id, await readActivity(username, { project: row.project!, issueNumber: row.issueNumber!, mergeRequest: row.mergeRequest, issueOnly: !!row.reportedAt && !row.fixedAt && !row.mergeRequest }), restore);
      } catch (error) {
        console.error(`drupal.org replies for #${row.issueNumber} failed`, error);
      }
    }));
  }
}

/** Whose branches these are: most of the merge requests made from the branches the Mac reported. */
async function findUsername(userId: string): Promise<string | null> {
  const rows = await prisma.contribution.findMany({
    where: { userId, removedAt: null, project: { not: null }, branch: { not: null }, macSeenAt: { not: null }, pushedAt: { not: null } },
    select: { project: true, branch: true },
    orderBy: { createdAt: "desc" },
    take: 6,
  });
  const found = await Promise.all(rows.map((row) =>
    read(mergeRequestsSchema, `${GITLAB}/projects/${encodeURIComponent(`project/${row.project}`)}/merge_requests?${query({ state: "all", source_branch: row.branch! })}`).catch(() => [])));
  const count = new Map<string, number>();
  for (const { author } of found.flat()) count.set(author.username, (count.get(author.username) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export type DrupalAccountView = { username: string; checkedAt: string | null };

export async function getDrupalAccount(userId: string): Promise<DrupalAccountView | null> {
  const row = await prisma.drupalAccount.findUnique({ where: { userId }, select: { username: true, checkedAt: true } });
  return row && { username: row.username, checkedAt: row.checkedAt?.toISOString() ?? null };
}

/** Whether drupal.org has this user; remembers it when it does. */
export async function saveDrupalAccount(userId: string, username: string) {
  const user = (await read(usersSchema, `${GITLAB}/users?${query({ username })}`))[0];
  if (!user) return false;
  await prisma.drupalAccount.upsert({ where: { userId }, create: { userId, username: user.username }, update: { username: user.username, checkedAt: null } });
  return true;
}

/** Reads drupal.org and updates the table. False when it isn't known yet whose account to read. `restore` turns steps the user unticked back on when drupal.org shows them done. */
export async function checkDrupal(userId: string, { restore = false } = {}): Promise<boolean> {
  let username = (await getDrupalAccount(userId))?.username ?? null;
  if (!username) {
    username = await findUsername(userId);
    if (!username) return false;
    await prisma.drupalAccount.upsert({ where: { userId }, create: { userId, username }, update: {} });
  }
  // Comments are extra: without them the merge requests still count.
  const [mergeRequests, drupalComments, gitlabComments] = await Promise.all([
    readMergeRequests(username),
    readDrupalComments(username).catch(() => []),
    readGitlabComments(username).catch(() => []),
  ]);
  const issues = await readIssues(username, gitlabComments);
  const first = new Map<number, Date>();
  // A short number is a new project's own count, not one that names an issue by itself.
  const named = gitlabComments.filter(({ issue }) => issue >= 100_000).map(({ issue, at }): [number, Date] => [issue, at]);
  for (const [issue, at] of [...drupalComments, ...named]) if (!first.has(issue) || at < first.get(issue)!) first.set(issue, at);
  await applyDrupalCheck(userId, mergeRequests, issues, first, restore);
  await checkActivity(userId, username, restore);
  await prisma.drupalAccount.updateMany({ where: { userId }, data: { checkedAt: new Date() } });
  return true;
}
