"use client";

import { format } from "date-fns";
import { ArrowUpRight, GitPullRequest, Plus, RefreshCw, Search } from "lucide-react";
import { useRef, useState, type CSSProperties } from "react";

import { ContributionForm } from "@/components/contributions/contribution-form";
import { ContributionPanel } from "@/components/contributions/contribution-panel";
import { DrupalStatus } from "@/components/contributions/drupal-status";
import { MacConnect } from "@/components/contributions/mac-connect";
import { STEP_ICON } from "@/components/contributions/step-icon";
import type { ContributionDetail, ContributionRow, DrupalAccountView, MacConnectionView } from "@/components/contributions/types";
import { useDrupalCheck } from "@/components/contributions/use-drupal-check";
import { useRefreshOnReturn } from "@/components/contributions/use-refresh-on-return";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { CONTRIBUTION_STATUSES, CONTRIBUTION_STEPS, lastActivity, localWork, nextStep, statusOf } from "@/lib/contribution-steps";

/**
 * /contributions as tracks: one bar per fix, filled as far as it has got under
 * the six step headings, and grouped by whose turn it is. A bar opens the fix
 * beside the list (contribution-panel.tsx). Nothing changes from here: Edit does that.
 */
export function ContributionsBoard({ rows, mac, drupal }: { rows: ContributionRow[]; mac: MacConnectionView | null; drupal: DrupalAccountView | null }) {
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<{ saved?: ContributionDetail } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  useRefreshOnReturn();
  const { checking, refresh } = useDrupalCheck(drupal);

  const all = rows.map((row) => {
    const next = nextStep(row);
    // The date the row shows: the reply when it's waiting on you, else the latest step.
    const last = next.group === "replied" && row.reply ? row.reply.at : lastActivity(row);
    return { ...row, next, last, sortAt: row.doneAt ?? last ?? "", local: row.steps.merged || row.closed ? null : localWork(row) };
  });
  const words = query.trim().toLowerCase().split(/\s+/);
  const shown = all.filter((row) => {
    const text = [row.module, row.title, row.issueNumber, row.mergeRequest, row.branch].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const groups = CONTRIBUTION_STATUSES.map((status) => ({ ...status, rows: shown.filter((row) => statusOf(row.next) === status.key).sort((a, b) => b.sortAt.localeCompare(a.sortAt)) })).filter((group) => group.rows.length);
  const count = (key: string) => all.filter((row) => statusOf(row.next) === key).length;
  const open = all.find((row) => row.id === openId);

  function close() {
    setOpenId(null);
    opener.current?.focus();
  }

  return (
    <div className="ct tk-focus">
      <div className="ct-sticky">
      <header className="ct-head">
        <div>
          <h1>Contributions</h1>
          {all.length ? <p>{all.length} {all.length === 1 ? "fix" : "fixes"}. {count("replied") ? `${count("replied")} with a new reply, ` : ""}{count("you")} your turn, {count("wait")} waiting, {count("merged")} merged.</p> : null}
        </div>
        <label className="ct-search">
          <Search aria-hidden="true" />
          <span className="sr-only">Search contributions</span>
          <input type="search" value={query} placeholder="Search module, issue or branch" onChange={(event) => setQuery(event.target.value)} />
        </label>
        <Button variant="secondary" size="lg" disabled={checking} aria-busy={checking || undefined} title="Load the latest from drupal.org" onClick={refresh}><RefreshCw className={checking ? "animate-spin" : undefined} aria-hidden="true" />{checking ? "Refreshing" : "Refresh"}</Button>
        <Button size="lg" onClick={() => setForm({})}><Plus aria-hidden="true" />Add contribution</Button>
      </header>
      {all.length ? (
        <div className="ct-steps" aria-hidden="true">
            {CONTRIBUTION_STEPS.map(({ key, column }) => {
              const Icon = STEP_ICON[key];
              return <p key={key}><Icon /><b>{column}</b><span>{shown.filter((row) => row.steps[key]).length}</span></p>;
            })}
          </div>
      ) : null}
      </div>

      {all.length === 0 ? (
        <EmptyState icon={GitPullRequest} title="No contributions yet" description="Add your drupal.org username or connect your Mac, and your fixes appear here." />
      ) : (
        <div className="ct-tracks">

          {groups.map((group) => (
            <section key={group.key} aria-labelledby={`ct-${group.key}`}>
              <h2 id={`ct-${group.key}`}>{group.label} <span>{group.rows.length}</span></h2>
              <ul>
                {group.rows.map((row) => {
                  // As far as the last step done: a merged fix is full even when no comment was needed.
                  const reach = CONTRIBUTION_STEPS.findLastIndex(({ key }) => row.steps[key]) + 1;
                  const { last } = row;
                  const doneOn = row.doneAt ? format(new Date(row.doneAt), "d MMM") : "";
                  return (
                    <li key={row.id}>
                      <div className="ct-track" data-status={group.key} style={{ "--ct-reach": `${(reach / CONTRIBUTION_STEPS.length) * 100}%` } as CSSProperties}>
                        <button
                          type="button"
                          className="ct-open"
                          aria-expanded={openId === row.id}
                          onClick={(event) => { opener.current = event.currentTarget; setOpenId(openId === row.id ? null : row.id); }}
                        >
                          <span className="ct-name">
                            <b>{row.module}</b>
                            <span>{row.title}</span>
                          </span>
                          <span className="sr-only">. {reach ? `Done up to: ${CONTRIBUTION_STEPS[reach - 1]!.label}` : "Nothing done yet"}.</span>
                          <span className="ct-end" title={row.local ?? undefined} suppressHydrationWarning>
                            {doneOn && group.key === "merged" ? `Merged ${doneOn}` : doneOn && group.key === "closed" ? `Closed ${doneOn}` : row.next.group === "done" && group.key === "merged" ? "Merged" : row.next.label}
                            {row.next.group !== "done" && last ? <time dateTime={last}>{format(new Date(last), "d MMM")}</time> : null}
                          </span>
                        </button>
                        {row.issueNumber && row.issueUrl ? <a className="ct-issue" href={row.issueUrl} target="_blank" rel="noreferrer">Issue #{row.issueNumber}<ArrowUpRight aria-hidden="true" /><span className="sr-only"> on drupal.org</span></a> : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {groups.length ? null : <p role="status" className="ct-none">Nothing matches “{query.trim()}”.</p>}

          {open ? (
            <div className="ct-side">
              <ContributionPanel key={open.id} item={open} status={statusOf(open.next)} onClose={close} onEdit={(saved) => { setOpenId(null); setForm({ saved }); }} />
            </div>
          ) : null}
        </div>
      )}

      <div className="ct-sources">
        <DrupalStatus account={drupal} checking={checking} />
        <MacConnect connection={mac} />
      </div>

      {form ? <ContributionForm saved={form.saved} onClose={() => setForm(null)} /> : null}
    </div>
  );
}
