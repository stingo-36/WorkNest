"use client";

import { format, formatDistanceStrict } from "date-fns";
import { ArrowUpRight, Check, Copy, FolderGit2, Globe, Lock, Maximize2, RefreshCw, RotateCw, Search, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";

import { checkGithub } from "@/actions/github";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { GITHUB_PROBLEMS, needsNewToken, type GithubProblem } from "@/lib/github-problems";

/** Mirrors of lib/github.ts Repo and GithubConnectionView (that module is server-only). */
type Repo = { id: number; name: string; owner: string; description: string; url: string; language: string; updatedAt: string | null; pushedAt: string | null; isPrivate: boolean; isFork: boolean; isArchived: boolean };
type Connection = { id: string; owner: string; checkedAt: string | null; problem: GithubProblem | null; partial: boolean };

const STALE_MS = 10 * 60 * 1000;

const SHOWN = [
  { key: "all", label: "All" },
  { key: "public", label: "Public" },
  { key: "private", label: "Private" },
] as const;
type Shown = (typeof SHOWN)[number]["key"];

const SORTS = {
  recent: { label: "Last push", compare: (a: Repo, b: Repo) => (whenOf(b) ?? "").localeCompare(whenOf(a) ?? "") },
  name: { label: "Name", compare: (a: Repo, b: Repo) => a.name.localeCompare(b.name) },
  // No language goes last.
  language: { label: "Language", compare: (a: Repo, b: Repo) => Number(!a.language) - Number(!b.language) || a.language.localeCompare(b.language) || a.name.localeCompare(b.name) },
};
type Sort = keyof typeof SORTS;

/** A push is what matters; GitHub's "updated" also moves for a new star or description. */
const whenOf = (repo: Repo) => repo.pushedAt ?? repo.updatedAt;
const keyOf = (repo: Repo) => `${repo.owner}/${repo.id}`;

type About = { state: "ok" | "none" | "denied" | "failed"; about: string };
const FAILED: About = { state: "failed", about: "" };
/** The server allows each of its three GitHub steps 20 s; past this, say so instead of waiting. */
const ABOUT_WAIT_MS = 65_000;

/** `/api/github/about`, not a server action: actions run one at a time, so this waited behind Refresh. */
async function fetchAbout(repo: Repo): Promise<About> {
  try {
    const search = new URLSearchParams({ owner: repo.owner, repoId: String(repo.id) });
    const response = await fetch(`/api/github/about?${search}`, { cache: "no-store", signal: AbortSignal.timeout(ABOUT_WAIT_MS) });
    if (!response.ok) return FAILED;
    const about = (await response.json()) as Partial<About>;
    return typeof about.about === "string" && (about.state === "ok" || about.state === "none" || about.state === "denied") ? { state: about.state, about: about.about } : FAILED;
  } catch {
    return FAILED;
  }
}

/** "Project description": the README's own words, or why there are none. */
function aboutText(about: About | undefined) {
  if (!about) return "Reading the README…";
  if (about.state === "ok") return about.about;
  if (about.state === "none") return "No description in its README yet.";
  if (about.state === "denied") return "Your GitHub token can’t read this README. Make a new one in Profile → GitHub.";
  return "Couldn’t read the README just now.";
}

/** Everything about the chosen repository, on graphite. Beside the list from 64rem, under its row before that. */
function RepoDetails({ repo, about, manyOwners, inline, onRead, onRetry }: { repo: Repo; about: About | undefined; manyOwners: boolean; inline?: boolean; onRead: () => void; onRetry: () => void }) {
  const [copied, setCopied] = useState(false);
  const when = whenOf(repo);
  const address = `${repo.url}.git`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy. Select the address and copy it yourself.");
    }
  }

  return (
    <div className="gh-open" data-inline={inline || undefined}>
      <div>
        <p className="gh-kind">{repo.isPrivate ? <Lock aria-hidden="true" /> : <Globe aria-hidden="true" />}{repo.isPrivate ? "Private" : "Public, anyone can see it"}</p>
        {inline ? null : <h2>{repo.name}</h2>}
        {manyOwners || repo.isFork || repo.isArchived ? <p className="gh-extra">{[manyOwners ? `Belongs to ${repo.owner}.` : "", repo.isFork ? "A fork of another repository." : "", repo.isArchived ? "Archived, so it can’t change." : ""].filter(Boolean).join(" ")}</p> : null}
      </div>
      <div className="gh-about">
        {repo.description ? <p>{repo.description}</p> : null}
        <h3>Project description</h3>
        <div aria-live="polite">
          {about?.state === "ok" ? (
            // Cut to a few lines here; the whole of it opens in a popup.
            <button type="button" className="gh-readme" onClick={onRead}>
              <span>{about.about}</span>
              <span className="gh-readme-all"><Maximize2 aria-hidden="true" />Read all</span>
            </button>
          ) : <p className="whitespace-pre-line">{aboutText(about)}</p>}
          {about?.state === "failed" ? <button type="button" className="gh-retry" onClick={onRetry}><RotateCw aria-hidden="true" />Try again</button> : null}
        </div>
      </div>
      <dl>
        <div><dt>{repo.pushedAt ? "Last push" : "Last change"}</dt><dd>{when ? <time dateTime={when}>{format(new Date(when), "d MMM yyyy")}</time> : "Unknown"}</dd></div>
        <div><dt>Language</dt><dd>{repo.language || "None"}</dd></div>
      </dl>
      <a href={repo.url} target="_blank" rel="noreferrer" className="gh-go">Open on GitHub<ArrowUpRight aria-hidden="true" /><span className="sr-only">(new tab)</span></a>
      <div className="gh-copy">
        <code>{address}</code>
        <button type="button" aria-label={`Copy the address of ${repo.name}`} onClick={() => void copy()}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? "Copied" : "Copy"}</button>
      </div>
    </div>
  );
}

/**
 * /repositories: every repository the connected tokens can see, in one list with the
 * chosen one open beside it (2026-12-11). The list is the saved one; it is read again
 * with Refresh, and when the page opens and the last check is over 10 minutes old.
 */
export function RepositoriesBoard({ connections, repos, now }: { connections: Connection[]; repos: Repo[]; now: string }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState<Shown>("all");
  const [sort, setSort] = useState<Sort>("recent");
  const [picked, setPicked] = useState<string | null>(null);
  const [checking, startCheck] = useTransition();
  const opened = useRef(false);
  // By repository and its last push, so a new push reads the README again.
  const [abouts, setAbouts] = useState<Record<string, About>>({});
  /** Keys being read now: an answer is kept even if another repository was picked meanwhile. */
  const asking = useRef(new Set<string>());
  /** The repository whose whole Project description is open in a popup. */
  const [reading, setReading] = useState<Repo | null>(null);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    const old = connections.some((item) => !item.checkedAt || Date.now() - new Date(item.checkedAt).getTime() > STALE_MS);
    if (old) startCheck(async () => { await checkGithub(); });
  }, [connections]);

  function refresh() {
    startCheck(async () => {
      const result = await checkGithub();
      if (!result.ok) toast.error(result.error.message);
      // A problem is already on the page, above the list.
      else if (!result.data.some((item) => item.problem)) toast.success("Up to date with GitHub");
    });
  }

  const words = query.trim().toLowerCase().split(/\s+/);
  const matching = repos.filter((repo) => {
    const text = `${repo.owner}/${repo.name} ${repo.description} ${repo.language}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const visible = matching.filter((repo) => shown === "all" || repo.isPrivate === (shown === "private")).sort(SORTS[sort].compare);
  const chosen = visible.find((repo) => keyOf(repo) === picked) ?? visible[0];
  const aboutKey = (repo: Repo) => `${keyOf(repo)}@${whenOf(repo)}`;
  const wanted = chosen && !abouts[aboutKey(chosen)] ? aboutKey(chosen) : null;
  useEffect(() => {
    if (!wanted || !chosen || asking.current.has(wanted)) return;
    const repo = chosen;
    // A short wait, so typing a search doesn't read a README per letter.
    const timer = window.setTimeout(() => {
      asking.current.add(wanted);
      void fetchAbout(repo).then((about) => {
        asking.current.delete(wanted);
        setAbouts((current) => ({ ...current, [wanted]: about }));
      });
    }, 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  /** Forgets a failed read, so the effect above asks again. */
  function retry(repo: Repo) {
    setAbouts((current) => {
      const next = { ...current };
      delete next[aboutKey(repo)];
      return next;
    });
  }
  const readingAbout = reading ? abouts[aboutKey(reading)] : undefined;

  if (!connections.length) {
    return (
      <div className="gh tk-focus">
        <header className="gh-head"><h1>Repositories</h1></header>
        <EmptyState
          icon={FolderGit2}
          title="Connect GitHub to see your repositories"
          description="Public and private, in one place. WorkNest can only look at the list, never change anything."
          action={<Link href="/profile?section=github" className="inline-flex h-11 items-center rounded-full bg-sidebar px-5 text-base font-semibold text-sidebar-fg">Connect GitHub</Link>}
        />
      </div>
    );
  }

  const counts = { all: matching.length, public: matching.filter((repo) => !repo.isPrivate).length, private: matching.filter((repo) => repo.isPrivate).length };
  const troubled = connections.filter((item) => item.problem);
  const partial = connections.filter((item) => item.partial);
  const manyOwners = new Set(repos.map((repo) => repo.owner)).size > 1;

  return (
    <>
    <div className="gh tk-focus">
      <header className="gh-head">
        <h1>Repositories</h1>
        <label className="gh-search">
          <Search aria-hidden="true" />
          <span className="sr-only">Search repositories</span>
          <input type="search" value={query} placeholder="Name or language" onChange={(event) => setQuery(event.target.value)} />
        </label>
        <Button variant="secondary" size="lg" disabled={checking} aria-busy={checking || undefined} onClick={refresh}>
          <RefreshCw className={checking ? "animate-spin" : undefined} aria-hidden="true" />{checking ? "Refreshing" : "Refresh"}
        </Button>
      </header>

      {troubled.map((item) => (
        <div key={item.id} role="status" className="gh-trouble">
          <TriangleAlert aria-hidden="true" />
          <p><b>{item.owner}:</b> {GITHUB_PROBLEMS[item.problem!]} {repos.some((repo) => repo.owner === item.owner) ? "This is the last list WorkNest saved." : null}</p>
          {needsNewToken(item.problem) ? <Link href="/profile?section=github">Add a new token</Link> : null}
        </div>
      ))}

      {repos.length ? (
        <>
          <div className="gh-two">
            <section aria-label="Your repositories" className="gh-list">
              <div className="gh-bar">
                <div role="group" aria-label="Show">
                  {SHOWN.map(({ key, label }) => (
                    <button key={key} type="button" aria-pressed={shown === key} onClick={() => setShown(key)}>{label} <span>{counts[key]}</span></button>
                  ))}
                </div>
                <label>
                  Sort by
                  <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
                    {Object.entries(SORTS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
              </div>
              {visible.length ? (
                <ul>
                  {visible.map((repo) => {
                    const key = keyOf(repo);
                    const when = whenOf(repo);
                    const ago = when ? formatDistanceStrict(new Date(when), new Date(now), { addSuffix: true }) : "";
                    return (
                      <li key={key}>
                        {/* data-picked: on a phone nothing is open until a row is tapped. */}
                        <button type="button" className="gh-row" aria-pressed={repo === chosen} data-picked={key === picked || undefined} onClick={() => setPicked(key)}>
                          <span className="gh-icon">{repo.isPrivate ? <Lock aria-hidden="true" /> : <FolderGit2 aria-hidden="true" />}</span>
                          <span className="gh-name">
                            <b>{repo.name}</b>
                            {repo.isPrivate ? <span className="sr-only">Private</span> : null}
                            <span className="gh-line">{repo.description || (manyOwners ? repo.owner : "No description")}</span>
                            <span className="gh-short">{[repo.language, ago].filter(Boolean).join(", ")}</span>
                          </span>
                          <span className="gh-lang">{repo.language}</span>
                          <span className="gh-when">{ago}</span>
                        </button>
                        {key === picked ? <RepoDetails repo={repo} about={abouts[aboutKey(repo)]} manyOwners={manyOwners} inline onRead={() => setReading(repo)} onRetry={() => retry(repo)} /> : null}
                      </li>
                    );
                  })}
                </ul>
              ) : <p role="status" className="gh-none">{query.trim() ? `Nothing matches “${query.trim()}”.` : `No ${shown} repositories.`}</p>}
            </section>
            {chosen ? <aside aria-label="Chosen repository" className="gh-side"><RepoDetails key={keyOf(chosen)} repo={chosen} about={abouts[aboutKey(chosen)]} manyOwners={manyOwners} onRead={() => setReading(chosen)} onRetry={() => retry(chosen)} /></aside> : null}
          </div>
          {partial.length ? <p className="gh-note">GitHub didn’t send the whole list for {partial.map((item) => item.owner).join(", ")}. Its search stops at 1,000 repositories, so the ones changed longest ago may be missing.</p> : null}
        </>
      ) : troubled.length ? null : (
        <EmptyState icon={FolderGit2} title="No repositories yet" description={`GitHub has none for ${connections.map((item) => item.owner).join(", ")}. New ones appear here after a refresh.`} />
      )}
    </div>
    {/* Outside .gh, so the page's heading styles don't reach the popup's title. */}
    {reading && readingAbout?.state === "ok" ? (
      <Modal
        open
        onClose={() => setReading(null)}
        eyebrow="Project description"
        title={reading.name}
        sheetOnPhone
        footer={<a href={`${reading.url}#readme`} target="_blank" rel="noreferrer" className="gh-go gh-go-modal">Open the README on GitHub<ArrowUpRight aria-hidden="true" /><span className="sr-only">(new tab)</span></a>}
      >
        <p className="gh-readme-full">{readingAbout.about}</p>
      </Modal>
    ) : null}
    </>
  );
}
