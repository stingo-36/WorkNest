#!/usr/bin/env node
/*
 * WorkNest Mac check. Looks through one folder for drupal.org git checkouts and
 * tells WorkNest which issue branches have work on them, and whether it's pushed.
 *
 *   install --url <WorkNest> --token <token> --folder <folder>
 *                  saves the settings, checks once, then every 15 minutes
 *   check          checks now and reports
 *   check --dry-run   shows what it would report, and sends nothing
 *   uninstall      stops the timer and deletes the settings and this script
 *
 * It also reads docs/issues.md files in that folder, and sends each entry that
 * has an "**Issue:**" line with a drupal.org link, so WorkNest can show it.
 *
 * It only reads. It never changes, fetches or pushes anything, and never sends
 * code: only the project, issue number, branch, folder, your commit message,
 * counts, and those entries. Settings live in ~/.worknest/mac-check.json.
 */
import { execFile, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdir, readdir, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const HOME = homedir();
const DIR = join(HOME, ".worknest");
const SETTINGS = join(DIR, "mac-check.json");
const LAST = join(DIR, "mac-check.log");
const LABEL = "app.worknest.mac-check";
const PLIST = join(HOME, "Library", "LaunchAgents", `${LABEL}.plist`);
const EVERY_SECONDS = 15 * 60;
const MAX_DEPTH = 8;
const SKIP = new Set([".git", "node_modules", "vendor", "core", "sites", ".ddev"]);

const run = promisify(execFile);

/** One git answer, or "" when git has none. `--no-optional-locks` keeps it out of the way of your own git. */
async function git(repo, ...args) {
  try {
    const { stdout } = await run("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "-C", repo, ...args], { maxBuffer: 32 * 1024 * 1024, timeout: 30_000 });
    return stdout.trim();
  } catch {
    return "";
  }
}

const lines = (text) => (text ? text.split("\n") : []);

/** Every git checkout under a folder, nested ones included. */
async function findRepos(folder, depth = 0) {
  let entries;
  try { entries = await readdir(folder, { withFileTypes: true }); } catch { return []; }
  const found = entries.some((entry) => entry.name === ".git") ? [folder] : [];
  if (depth >= MAX_DEPTH) return found;
  const nested = await Promise.all(entries.filter((entry) => entry.isDirectory() && !SKIP.has(entry.name)).map((entry) => findRepos(join(folder, entry.name), depth + 1)));
  return found.concat(...nested);
}

/** Every docs/issues.md under a folder. */
async function findIssueFiles(folder, depth = 0) {
  let entries;
  try { entries = await readdir(folder, { withFileTypes: true }); } catch { return []; }
  const nested = await Promise.all(entries.filter((entry) => entry.isDirectory() && !SKIP.has(entry.name)).map(async (entry) => {
    const path = join(folder, entry.name);
    const here = entry.name === "docs" && existsSync(join(path, "issues.md")) ? [join(path, "issues.md")] : [];
    return depth >= MAX_DEPTH ? here : here.concat(await findIssueFiles(path, depth + 1));
  }));
  return nested.flat();
}

/** An entry is about the issue its "- **Issue:** [...](drupal.org link)" line names, whatever else it mentions. */
const ISSUE_LINE = /^\s*[-*]\s+\*\*Issue(?::\*\*|\*\*:).*?drupal\.org\/(?:project\/[a-z0-9_]+\/issues|node)\/(\d{4,9})/im;

/** The file cut at its "## " headings, one text per issue. Two entries for one issue stay together. */
async function readWriteUps(folder) {
  const byIssue = new Map();
  for (const path of (await findIssueFiles(folder)).sort()) {
    const entries = [];
    let fenced = false;
    for (const line of (await readFile(path, "utf8")).replaceAll("\r\n", "\n").split("\n")) {
      if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
      if (!fenced && /^## /.test(line)) entries.push([line]);
      else entries.at(-1)?.push(line);
    }
    for (const entry of entries) {
      const text = entry.join("\n").trim();
      const issue = Number(ISSUE_LINE.exec(text)?.[1]);
      if (issue) byIssue.set(issue, byIssue.has(issue) ? `${byIssue.get(issue)}\n\n${text}` : text);
    }
  }
  return [...byIssue].slice(0, 300).map(([issueNumber, text]) => ({ issueNumber, text: text.slice(0, 20_000) }));
}

/** Issue number in a branch or remote name, e.g. "3575564-select-arrow". */
const issueIn = (name) => /(?:^|\D)(\d{6,9})(?:\D|$)/.exec(name)?.[1] ?? null;

/** drupal.org remotes: project/tagify, or the issue fork issue/tagify-3575564. */
const DRUPAL = /(?:@|\/\/(?:[^/@]+@)?)git\.drupal(?:code)?\.org[:/](?:project|issue)\/([a-z0-9_]+?)(?:-(\d+))?(?:\.git)?$/;

async function readRepo(repo) {
  const remotes = new Map();
  for (const line of lines(await git(repo, "remote", "-v"))) {
    const [name, url] = line.split(/\s+/);
    const match = DRUPAL.exec(url);
    if (match) remotes.set(name, { project: match[1], issue: match[2] ?? null });
  }
  if (!remotes.size) return []; // not a drupal.org project: none of WorkNest's business
  const project = [...remotes.values()][0].project;

  const me = (await git(repo, "config", "user.email")).toLowerCase();
  const current = await git(repo, "branch", "--show-current");
  const refs = lines(await git(repo, "for-each-ref", "--format=%(refname)", "refs/remotes")).filter((ref) => !ref.endsWith("/HEAD"));
  const reports = [];

  for (const line of lines(await git(repo, "for-each-ref", "--format=%(refname:short)%09%(upstream:remotename)", "refs/heads"))) {
    const [branch, remote] = line.split("\t");
    const issue = issueIn(branch) ?? remotes.get(remote)?.issue;
    if (!issue) continue;

    // Your commits that aren't part of the project itself. A checkout that only
    // knows the issue's fork can't tell, so there the message must name the issue.
    const base = refs.filter((ref) => !ref.includes(issue));
    const log = async (not) => lines(await git(repo, "log", "-n", "200", "--format=%H%x09%ae%x09%ct%x09%s", `refs/heads/${branch}`, ...(not.length ? ["--not", ...not] : []), "--"))
      .map((entry) => { const [hash, email, time, ...subject] = entry.split("\t"); return { hash, email: email.toLowerCase(), time: Number(time), subject: subject.join("\t") }; });
    const mine = (await log(base)).filter((commit) => me && commit.email === me && (base.length || commit.subject.includes(issue)));
    const local = new Set((await log(refs)).map((commit) => commit.hash));
    const unpushed = mine.filter((commit) => local.has(commit.hash)).length;
    const uncommitted = branch === current ? lines(await git(repo, "status", "--porcelain")).length : 0;

    const message = mine[0]?.subject ?? "";
    reports.push({
      project,
      issueNumber: Number(issue),
      branch,
      folder: repo.startsWith(`${HOME}/`) ? `~${repo.slice(HOME.length)}` : repo,
      // "Issue #123: Fix it" or "fix: #123 Fix it" -> "Fix it"
      title: message.replace(/^(?:issue|[a-z]+(?:\([^)]*\))?:)?\s*#\d+\s*(?:by [^:]+)?[:,-]?\s*/i, "").slice(0, 300),
      commitMessage: message.slice(0, 5000),
      fixed: mine.length + uncommitted > 0,
      pushed: mine.length > 0 && unpushed === 0,
      uncommitted,
      unpushed,
      time: mine[0]?.time ?? 0,
    });
  }
  return reports;
}

/** One report per issue. The same issue in two folders counts once: the one worked on last. */
async function readFolder(folder) {
  const all = (await Promise.all((await findRepos(folder)).map(readRepo))).flat();
  const byIssue = new Map();
  for (const report of all.sort((a, b) => Number(a.fixed) - Number(b.fixed) || a.time - b.time)) byIssue.set(report.issueNumber, report);
  return [...byIssue.values()].map((report) => { const sent = { ...report }; delete sent.time; return sent; });
}

async function check({ dryRun }) {
  const settings = JSON.parse(await readFile(SETTINGS, "utf8").catch(() => { throw new Error("Not set up yet. Get the command from WorkNest: Contributions, Connect your Mac."); }));
  // A missing folder (an unplugged disk, say) must not read as "nothing left to push".
  if (!existsSync(settings.folder)) throw new Error(`The folder is missing: ${settings.folder}`);
  const [contributions, writeUps] = await Promise.all([readFolder(settings.folder), readWriteUps(settings.folder)]);
  for (const item of contributions) {
    const state = item.pushed && !item.uncommitted ? "pushed" : item.fixed ? `on your Mac (${item.uncommitted} files not committed, ${item.unpushed} commits not pushed)` : "nothing of yours yet";
    console.log(`${item.project} #${item.issueNumber}: ${state}`);
  }
  if (!contributions.length) console.log("No drupal.org issue branches found.");
  if (writeUps.length) console.log(`From docs/issues.md: ${writeUps.map((item) => `#${item.issueNumber}`).join(", ")}`);
  if (dryRun) { console.log("Dry run: nothing was sent."); return; }

  const response = await fetch(`${settings.url}/api/contributions/check`, {
    method: "POST",
    headers: { Authorization: `Bearer ${settings.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ contributions, writeUps }),
    signal: AbortSignal.timeout(30_000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? `WorkNest answered ${response.status}.`);
  console.log(`WorkNest is up to date.${result.added ? ` Added ${result.added}.` : ""}`);
}

/** A Node that stays put: one from nvm or inside Homebrew's Cellar disappears when it's upgraded. */
function stableNode() {
  for (const path of ["/opt/homebrew/bin/node", "/usr/local/bin/node"]) {
    try { if (Number(/^v(\d+)/.exec(execFileSync(path, ["--version"], { encoding: "utf8" }))?.[1]) >= 20) return path; } catch { /* not there */ }
  }
  return process.execPath;
}

const xml = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const domain = `gui/${process.getuid?.()}`;
const stopTimer = () => run("launchctl", ["bootout", `${domain}/${LABEL}`]).catch(() => undefined);

async function install(options) {
  if (process.platform !== "darwin") throw new Error("The timer needs a Mac.");
  const { url, token, folder: given } = options;
  if (!url || !token || !given) throw new Error("Missing --url, --token or --folder. Copy the whole command from WorkNest.");
  const folder = resolve(given.replace(/^~(?=\/|$)/, HOME));
  if (!existsSync(folder)) throw new Error(`There's no folder at ${folder}. Get a new command from WorkNest with the right one.`);
  const { origin, protocol, hostname } = new URL(url);
  if (protocol !== "https:" && hostname !== "localhost") throw new Error("WorkNest's address must start with https://.");

  await mkdir(DIR, { recursive: true });
  await writeFile(SETTINGS, `${JSON.stringify({ url: origin, token, folder }, null, 2)}\n`, { mode: 0o600 });
  await chmod(SETTINGS, 0o600); // the mode above only counts for a new file
  await check({ dryRun: false });

  const script = fileURLToPath(import.meta.url);
  await mkdir(join(HOME, "Library", "LaunchAgents"), { recursive: true });
  await writeFile(PLIST, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array><string>${xml(stableNode())}</string><string>${xml(script)}</string><string>check</string><string>--quiet</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string></dict>
  <key>StartInterval</key><integer>${EVERY_SECONDS}</integer>
  <key>ProcessType</key><string>Background</string>
</dict>
</plist>
`);
  await stopTimer();
  // launchctl may still be letting go of an earlier timer, so try a few times.
  for (let attempt = 1; ; attempt++) {
    try { await run("launchctl", ["bootstrap", domain, PLIST]); break; } catch (error) {
      if (attempt === 5) throw new Error(`The check worked, but the 15-minute timer didn't start: ${(error.stderr || error.message).trim()}`);
      await new Promise((done) => setTimeout(done, 1000));
    }
  }
  console.log("Done. It checks every 15 minutes while your Mac is on.");
}

async function uninstall() {
  await stopTimer();
  await Promise.all([PLIST, SETTINGS, LAST, join(DIR, "mac-check.mjs")].map((path) => rm(path, { force: true })));
  await rmdir(DIR).catch(() => undefined); // only when nothing else is in it
  console.log("Removed. WorkNest keeps your table.");
}

const [command = "check", ...rest] = process.argv.slice(2);
const option = (name) => { const at = rest.indexOf(`--${name}`); return at === -1 ? undefined : rest[at + 1]; };
/** Run by the timer: keep just the last result, in a file, instead of printing. */
const quiet = rest.includes("--quiet");
const said = [];
if (quiet) console.log = (text) => said.push(text);

let failure = null;
try {
  if (command === "install") await install({ url: option("url"), token: option("token"), folder: option("folder") });
  else if (command === "uninstall") await uninstall();
  else if (command === "check") await check({ dryRun: rest.includes("--dry-run") });
  else throw new Error(`Unknown command "${command}". Use install, check or uninstall.`);
} catch (error) {
  failure = error.name === "TimeoutError" || error.message === "fetch failed" ? "Couldn't reach WorkNest. It tries again in 15 minutes." : error.message;
}
if (quiet) await writeFile(LAST, `${new Date().toLocaleString()}\n${[...said, failure].filter(Boolean).join("\n")}\n`);
else if (failure) console.error(failure);
process.exitCode = failure ? 1 : 0;
