import "server-only";

import { Client, SdkHttpError, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { z } from "zod";

import { GITHUB_PROBLEMS, type GithubProblem } from "@/lib/github-problems";
import { prisma } from "@/lib/prisma";
import { aboutFromReadme, readmeName } from "@/lib/readme";
import { open, seal } from "@/lib/secret-box";

/**
 * Profile → GitHub and /repositories, through GitHub's own MCP server. WorkNest is
 * the MCP client: no AI is involved. The server is told to offer three read-only tools
 * and nothing else, on top of the token itself being read-only.
 *
 * GitHub has no "list my repositories" tool, so each owner is searched by name. The
 * last list is kept, so the page opens at once and still shows it when GitHub says no.
 *
 * Never log an error from here: a request carries the token.
 */

const SERVER = new URL("https://api.githubcopilot.com/mcp/");
/** `get_file_contents` only ever reads a repository's top folder and its README (`readAbout`). */
const TOOLS = "get_me,search_repositories,get_file_contents";
const PAGE_SIZE = 100;
/** GitHub's search never returns more than this, whatever the total. */
const SEARCH_LIMIT = 1000;
const TIMEOUT_MS = 20_000;
const CLOSE_WAIT_MS = 3_000;

const repoSchema = z.object({
  id: z.number(),
  name: z.string(),
  /** "owner/name" */
  full_name: z.string(),
  description: z.string().nullish(),
  // It becomes a link, so nothing but GitHub is let through.
  html_url: z.string().startsWith("https://github.com/"),
  language: z.string().nullish(),
  updated_at: z.string().nullish(),
  pushed_at: z.string().nullish(),
  private: z.boolean(),
  fork: z.boolean().default(false),
  archived: z.boolean().default(false),
});
const searchSchema = z.object({ total_count: z.number(), incomplete_results: z.boolean().default(false), items: z.array(repoSchema).nullable() });
const meSchema = z.object({ login: z.string().min(1) });

const storedRepoSchema = z.object({
  id: z.number(),
  name: z.string(),
  owner: z.string(),
  description: z.string(),
  url: z.string(),
  language: z.string(),
  updatedAt: z.string().nullable(),
  /** Null in lists saved before 2026-12-11, or if GitHub leaves it out. */
  pushedAt: z.string().nullable().default(null),
  isPrivate: z.boolean(),
  isFork: z.boolean(),
  isArchived: z.boolean(),
});
export type Repo = z.infer<typeof storedRepoSchema>;

class GithubError extends Error {
  constructor(readonly problem: GithubProblem) {
    super(GITHUB_PROBLEMS[problem]);
  }
}

/** A tool's refusal is only text, e.g. "failed to search …: 403 API rate limit exceeded". */
function problemIn(message: string): GithubProblem {
  if (/rate limit|\b429\b/i.test(message)) return "rate";
  if (/\b401\b|bad credentials/i.test(message)) return "expired";
  if (/\b422\b|cannot be searched|\b404\b|\b403\b/i.test(message)) return "owner";
  return "offline";
}

/** Connects with the token, runs `work`, and always hangs up. Throws only GithubError. */
async function withGithub<T>(token: string, work: (call: <S extends z.ZodType>(tool: string, schema: S, args?: Record<string, unknown>) => Promise<z.output<S>>, readFile: (args: Record<string, unknown>) => Promise<string>) => Promise<T>): Promise<T> {
  const client = new Client({ name: "worknest", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(SERVER, {
    requestInit: { headers: { Authorization: `Bearer ${token}`, "X-MCP-Readonly": "true", "X-MCP-Tools": TOOLS } },
  });
  try {
    await client.connect(transport, { timeout: TIMEOUT_MS });
    return await work(async (tool, schema, args = {}) => {
      const result = await client.callTool({ name: tool, arguments: args }, { timeout: TIMEOUT_MS });
      const text = result.content.map((part) => (part.type === "text" ? part.text : "")).join("");
      if (result.isError) throw new GithubError(problemIn(text));
      return schema.parse(JSON.parse(text));
    }, async (args) => {
      // A file comes as an attached resource; the text beside it is only a note.
      const result = await client.callTool({ name: "get_file_contents", arguments: args }, { timeout: TIMEOUT_MS });
      if (result.isError) throw new GithubError(problemIn(result.content.map((part) => (part.type === "text" ? part.text : "")).join("")));
      for (const part of result.content) if (part.type === "resource" && "text" in part.resource) return part.resource.text;
      return "";
    });
  } catch (error) {
    if (error instanceof GithubError) throw error;
    if (error instanceof SdkHttpError) throw new GithubError(error.status === 401 || error.status === 403 ? "expired" : error.status === 429 ? "rate" : "offline");
    throw new GithubError("offline");
  } finally {
    // Hanging up is a request too: never let it hold the answer.
    await Promise.race([client.close(), new Promise((resolve) => setTimeout(resolve, CLOSE_WAIT_MS))]).catch(() => undefined);
  }
}

type Listing = { login: string; repos: Repo[]; partial: boolean };

/** Every repository of `owner` (by default, of whoever made the token) that the token can see. */
function readRepos(token: string, owner?: string): Promise<Listing> {
  return withGithub(token, async (call) => {
    const { login } = await call("get_me", meSchema);
    const found = new Map<number, Repo>();
    let total = 0;
    let incomplete = false;
    for (let page = 1; page <= SEARCH_LIMIT / PAGE_SIZE; page += 1) {
      // Search leaves forks out unless it's asked for them. The short answer has no push date, so the full one is asked for.
      const result = await call("search_repositories", searchSchema, { query: `user:${owner ?? login} fork:true`, sort: "updated", order: "desc", perPage: PAGE_SIZE, page, minimal_output: false });
      const items = result.items ?? [];
      total = result.total_count;
      incomplete ||= result.incomplete_results;
      // By id: a repository updated between two pages would appear on both.
      for (const item of items) {
        found.set(item.id, {
          id: item.id,
          name: item.name,
          owner: item.full_name.split("/")[0]!,
          description: item.description ?? "",
          url: item.html_url,
          language: item.language ?? "",
          updatedAt: item.updated_at ?? null,
          pushedAt: item.pushed_at ?? null,
          isPrivate: item.private,
          isFork: item.fork,
          isArchived: item.archived,
        });
      }
      if (!items.length || page * PAGE_SIZE >= total) break;
    }
    return { login, repos: [...found.values()], partial: incomplete || total > SEARCH_LIMIT };
  });
}

/** What Profile and /repositories may see. Never the token. */
export type GithubConnectionView = {
  id: string;
  owner: string;
  checkedAt: string | null;
  problem: GithubProblem | null;
  partial: boolean;
  repoCount: number;
  privateCount: number;
};

const reposOf = (value: unknown) => storedRepoSchema.array().catch([]).parse(value);
const isProblem = (value: string | null): value is GithubProblem => value !== null && value in GITHUB_PROBLEMS;

export async function getGithub(userId: string): Promise<{ connections: GithubConnectionView[]; repos: Repo[] }> {
  const rows = await prisma.githubConnection.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { id: true, owner: true, checkedAt: true, problem: true, partial: true, repos: true },
  });
  const read = rows.map((row) => ({ ...row, repos: reposOf(row.repos) }));
  return {
    connections: read.map(({ repos, checkedAt, problem, ...row }) => ({
      ...row,
      checkedAt: checkedAt?.toISOString() ?? null,
      problem: isProblem(problem) ? problem : null,
      repoCount: repos.length,
      privateCount: repos.filter((repo) => repo.isPrivate).length,
    })),
    repos: read.flatMap((row) => row.repos).sort((a, b) => (b.pushedAt ?? b.updatedAt ?? "").localeCompare(a.pushedAt ?? a.updatedAt ?? "")),
  };
}

/** Saves a token only once GitHub has answered it. A second one for the same owner replaces the first. */
export async function connectGithub(userId: string, token: string, owner?: string): Promise<{ ok: true } | { ok: false; problem: GithubProblem }> {
  let listing: Listing;
  try {
    listing = await readRepos(token, owner);
  } catch (error) {
    return { ok: false, problem: error instanceof GithubError ? error.problem : "offline" };
  }
  // GitHub ignores case in names, so its own spelling is kept: one row per owner.
  const name = listing.repos[0]?.owner ?? (owner && owner.toLowerCase() !== listing.login.toLowerCase() ? owner.toLowerCase() : listing.login);
  const data = { login: listing.login, token: seal(token), repos: listing.repos, partial: listing.partial, checkedAt: new Date(), problem: null };
  await prisma.githubConnection.upsert({ where: { userId_owner: { userId, owner: name } }, create: { userId, owner: name, ...data }, update: data });
  return { ok: true };
}

/** Reads every connected owner again. A failure keeps the list from before and says why. */
export async function checkGithub(userId: string) {
  const rows = await prisma.githubConnection.findMany({ where: { userId }, select: { id: true, owner: true, token: true } });
  for (const row of rows) {
    // Only if the token is still the one just used: it may have been replaced meanwhile.
    const same = { id: row.id, userId, token: row.token };
    try {
      const token = open(row.token);
      if (!token) throw new GithubError("unreadable");
      const { repos, partial } = await readRepos(token, row.owner);
      await prisma.githubConnection.updateMany({ where: same, data: { repos, partial, checkedAt: new Date(), problem: null } });
    } catch (error) {
      if (!(error instanceof GithubError)) throw error;
      await prisma.githubConnection.updateMany({ where: same, data: { checkedAt: new Date(), problem: error.problem } });
    }
  }
}

export type RepoAbout = { state: "ok" | "none" | "denied"; about: string };

/**
 * What a repository is about, from its README (lib/readme.ts). Kept until the
 * repository is pushed to, which is the only way its README can change. Null when it
 * isn't on the saved list or GitHub didn't answer, so the next look tries again.
 */
export async function readAbout(userId: string, owner: string, repoId: number): Promise<RepoAbout | null> {
  const row = await prisma.githubConnection.findUnique({ where: { userId_owner: { userId, owner } }, select: { id: true, token: true, repos: true } });
  const repo = row && reposOf(row.repos).find((item) => item.id === repoId);
  if (!row || !repo) return null;
  const key = { connectionId: row.id, repoId: String(repoId) };
  const pushedAt = repo.pushedAt ?? repo.updatedAt;
  const saved = await prisma.githubAbout.findUnique({ where: { connectionId_repoId: key } });
  // "denied" is tried again: the token may have been replaced by one that can read files.
  if (saved && saved.state !== "denied" && saved.pushedAt === pushedAt) return { state: saved.state as RepoAbout["state"], about: saved.about };

  const token = open(row.token);
  if (!token) return null;
  let found: RepoAbout;
  try {
    const readme = await withGithub(token, async (call, readFile) => {
      const files = await call("get_file_contents", z.array(z.object({ name: z.string(), type: z.string() })), { owner: repo.owner, repo: repo.name, path: "/" });
      const name = readmeName(files.filter((file) => file.type === "file").map((file) => file.name));
      return name ? readFile({ owner: repo.owner, repo: repo.name, path: name }) : "";
    });
    const about = aboutFromReadme(readme);
    found = { state: about ? "ok" : "none", about };
  } catch (error) {
    if (!(error instanceof GithubError) || error.problem !== "owner") return null;
    found = { state: "denied", about: "" };
  }
  const data = { ...found, pushedAt, readAt: new Date() };
  await prisma.githubAbout.upsert({ where: { connectionId_repoId: key }, create: { ...key, ...data }, update: data });
  return found;
}

/** Forgets the token and the saved list. The token itself is deleted on GitHub, by its owner. */
export async function disconnectGithub(userId: string, id: string) {
  const { count } = await prisma.githubConnection.deleteMany({ where: { id, userId } });
  return count > 0;
}
