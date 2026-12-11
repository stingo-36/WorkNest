"use client";

import { differenceInDays, formatDistance } from "date-fns";
import { ArrowUpRight, FolderGit2, Lock, RefreshCw, Search, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type CSSProperties } from "react";

import { checkGithub } from "@/actions/github";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { toast } from "@/components/ui/toast";
import { GITHUB_PROBLEMS, needsNewToken, type GithubProblem } from "@/lib/github-problems";

/** Mirrors of lib/github.ts Repo and GithubConnectionView (that module is server-only). */
type Repo = { id: number; name: string; owner: string; description: string; url: string; language: string; updatedAt: string | null; isPrivate: boolean; isFork: boolean; isArchived: boolean };
type Connection = { id: string; owner: string; checkedAt: string | null; problem: GithubProblem | null; partial: boolean };

const STALE_MS = 10 * 60 * 1000;

/** Newest first; a repository goes in the first group it fits. */
const AGES = [
  { label: "This week", days: 7 },
  { label: "This month", days: 30 },
  { label: "This year", days: 365 },
  { label: "Longer ago", days: Infinity },
];

const SHOWN = [
  { key: "all", label: "All" },
  { key: "public", label: "Public" },
  { key: "private", label: "Private" },
] as const;
type Shown = (typeof SHOWN)[number]["key"];

/**
 * /repositories: every repository the connected tokens can see, by when it last
 * changed. Private ones are ice blue with a lock, public ones pale graphite. The list is
 * the saved one; it is read again with Refresh, and when the page opens and the
 * last check is over 10 minutes old.
 */
export function RepositoriesBoard({ connections, repos, now }: { connections: Connection[]; repos: Repo[]; now: string }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState<Shown>("all");
  const [checking, startCheck] = useTransition();
  const opened = useRef(false);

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

  const words = query.trim().toLowerCase().split(/\s+/);
  const matching = repos.filter((repo) => {
    const text = `${repo.owner}/${repo.name} ${repo.description} ${repo.language}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const counts = { all: matching.length, public: matching.filter((repo) => !repo.isPrivate).length, private: matching.filter((repo) => repo.isPrivate).length };
  const visible = matching.filter((repo) => shown === "all" || repo.isPrivate === (shown === "private"));
  const groups = AGES.map((age, index) => ({
    ...age,
    repos: visible.filter((repo) => {
      const days = repo.updatedAt ? differenceInDays(new Date(now), new Date(repo.updatedAt)) : Infinity;
      return AGES.findIndex((item) => days < item.days || item.days === Infinity) === index;
    }),
  })).filter((group) => group.repos.length);
  const troubled = connections.filter((item) => item.problem);
  const partial = connections.filter((item) => item.partial);
  const manyOwners = new Set(repos.map((repo) => repo.owner)).size > 1;

  return (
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
          <div role="group" aria-label="Show" className="gh-split">
            {SHOWN.map(({ key, label }) => (
              <button key={key} type="button" data-kind={key} aria-pressed={shown === key} style={{ "--gh-part": key === "all" ? undefined : counts[key] } as CSSProperties} onClick={() => setShown(key)}>
                <b>{counts[key]}</b>
                <span>{key === "private" ? <Lock aria-hidden="true" /> : null}{label}</span>
              </button>
            ))}
          </div>

          {groups.map((group) => (
            <section key={group.label} aria-label={group.label} className="gh-group">
              <h2>{group.label} <span>{group.repos.length}</span></h2>
              <ul>
                {group.repos.map((repo) => (
                  <li key={`${repo.owner}/${repo.id}`}>
                    <a href={repo.url} target="_blank" rel="noreferrer" className="gh-repo" data-private={repo.isPrivate || undefined}>
                      <span className="gh-kind">
                        {repo.isPrivate ? <Lock aria-hidden="true" /> : null}
                        {repo.isPrivate ? "Private" : "Public"}{repo.isFork ? " · Fork" : ""}{repo.isArchived ? " · Archived" : ""}
                        <ArrowUpRight aria-hidden="true" />
                      </span>
                      {manyOwners ? <span className="gh-owner">{repo.owner}</span> : null}
                      <b>{repo.name}</b>
                      {repo.description ? <span className="gh-about">{repo.description}</span> : null}
                      <span className="gh-meta">
                        {repo.language ? <i>{repo.language}</i> : null}
                        {repo.updatedAt ? <time dateTime={repo.updatedAt}>{formatDistance(new Date(repo.updatedAt), new Date(now), { addSuffix: true })}</time> : null}
                      </span>
                      <span className="sr-only">Opens GitHub in a new tab</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {groups.length ? null : <p role="status" className="gh-none">{query.trim() ? `Nothing matches “${query.trim()}”.` : `No ${shown} repositories.`}</p>}
          {partial.length ? <p className="gh-note">GitHub didn’t send the whole list for {partial.map((item) => item.owner).join(", ")}. Its search stops at 1,000 repositories, so the ones changed longest ago may be missing.</p> : null}
        </>
      ) : troubled.length ? null : (
        <EmptyState icon={FolderGit2} title="No repositories yet" description={`GitHub has none for ${connections.map((item) => item.owner).join(", ")}. New ones appear here after a refresh.`} />
      )}
    </div>
  );
}
