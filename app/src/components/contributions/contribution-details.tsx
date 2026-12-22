"use client";

import { format } from "date-fns";
import { ArrowUpRight, ChevronLeft, ExternalLink, GitPullRequest, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { removeContribution } from "@/actions/contributions";
import { ContributionForm } from "@/components/contributions/contribution-form";
import { Facts, SectionPanel } from "@/components/contributions/contribution-writeup";
import { IssueTicks, NextStepLabel, STEP_ICON } from "@/components/contributions/step-icon";
import type { ContributionDetail } from "@/components/contributions/types";
import { useRefreshOnReturn } from "@/components/contributions/use-refresh-on-return";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { toast } from "@/components/ui/toast";
import { CONTRIBUTION_STEPS, isIssueOnly, localWork, nextStep, statusOf } from "@/lib/contribution-steps";
import { linkCommits, readParts, readWriteUp, type WriteUpField, type WriteUpSection } from "@/lib/contribution-writeup";

const day = (iso: string) => format(new Date(iso), "d MMM yyyy");
const section = (title: string, text: string): WriteUpSection => ({ title, fields: [], body: text, parts: [{ heading: null, text }] });

/** What the row itself knows, for a fix that isn't in docs/issues.md. */
function ownFacts(item: ContributionDetail): WriteUpField[] {
  return [
    ...(item.issueUrl ? [{ label: "Issue", value: `[#${item.issueNumber}](${item.issueUrl})` }] : []),
    ...(item.mergeRequestUrl ? [{ label: "Merge request", value: `[!${item.mergeRequest}](${item.mergeRequestUrl})` }] : []),
    ...(item.branch ? [{ label: "Branch", value: `\`${item.branch}\`` }] : []),
  ];
}

/**
 * One contribution to read, in its status colour like its bar in the list: a cover with
 * the facts, the texts to paste, and its six steps. The facts and texts are this issue's
 * part of docs/issues.md when the Mac check found one, else the ones kept here.
 */
export function ContributionDetails({ contribution: item }: { contribution: ContributionDetail }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  useRefreshOnReturn();

  const next = nextStep(item);
  const issueOnly = isIssueOnly(item);
  const local = item.steps.merged || item.closed ? null : localWork(item);
  const [entry, ...later] = readWriteUp(item.writeUp);
  const facts = entry ? linkCommits(entry) : ownFacts(item);
  if (item.folder) facts.push({ label: "Folder on your Mac", value: `\`${item.folder}\`` });
  const empty = !entry && !item.problem && !item.commentDraft && !item.commitMessage && !item.notes;

  async function remove() {
    const result = await removeContribution({ contributionId: item.id });
    if (!result.ok) { setRemoving(false); toast.error(result.error.message); return; }
    router.push("/contributions");
  }

  return (
    <div className="cd" data-status={statusOf(next)}>
      <Link href="/contributions" className="inline-flex min-h-11 items-center gap-1 justify-self-start text-md font-semibold text-accent-text hover:underline">
        <ChevronLeft className="size-4" aria-hidden="true" />
        Contributions
      </Link>

      <div className="cd-cover">
        <header>
          <div>
            <p>{entry?.name || item.module}{entry?.date ? `, ${day(`${entry.date}T00:00:00`)}` : ""}</p>
            <h1>{item.title}</h1>
          </div>
          <div className="cd-actions">
            {item.issueUrl ? <a href={item.issueUrl} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" />Open issue</a> : null}
            {item.mergeRequestUrl ? <a href={item.mergeRequestUrl} target="_blank" rel="noreferrer"><GitPullRequest aria-hidden="true" />Open !{item.mergeRequest}</a> : null}
            <button type="button" onClick={() => setEditing(true)}><Pencil aria-hidden="true" />Edit</button>
          </div>
        </header>
        <Facts facts={facts} />
      </div>

      <div className="cd-main">
        <div>
          {entry ? (
            <>
              {entry.sections.map((part, at) => <SectionPanel key={at} section={part} />)}
              {later.map((more, at) => (
                <div key={at} className="grid gap-5">
                  <div className="cd-cover">
                    <h2 className="text-xl">{more.name}{more.date ? `, ${day(`${more.date}T00:00:00`)}` : ""}</h2>
                    <Facts facts={linkCommits(more)} />
                  </div>
                  {more.sections.map((part, index) => <SectionPanel key={index} section={part} />)}
                </div>
              ))}
            </>
          ) : (
            <>
              {item.problem ? <SectionPanel section={issueOnly ? { ...section("The issue", item.problem), parts: readParts(item.problem) } : section("Problem and fix", item.problem)} copy={false} /> : null}
              {item.commentDraft ? <SectionPanel section={section("Issue comment", item.commentDraft)} /> : null}
              {item.commitMessage ? <SectionPanel section={section("Commit message", item.commitMessage)} raw /> : null}
            </>
          )}
          {item.notes ? <SectionPanel section={section("Your notes", item.notes)} copy={false} /> : null}
          {empty ? <p className="ct-none">No drafts or notes yet. Use Edit to add them.</p> : null}
        </div>

        <aside className="cd-steps" aria-label="Progress">
          <h2>Progress</h2>
          <NextStepLabel next={next} />
          {local ? <p>On your Mac: {local}.</p> : null}
          {issueOnly ? <IssueTicks item={item} next={next} dateFormat="d MMM yyyy" /> : <ul className="ct-ticks">
            {CONTRIBUTION_STEPS.map(({ key, label }) => {
              const Icon = STEP_ICON[key];
              return (
                <li key={key} data-done={item.steps[key] || undefined}>
                  <span><Icon aria-hidden="true" /></span>
                  <b>{label}</b>
                  <em suppressHydrationWarning>{item.dates[key] ? day(item.dates[key]) : next.group === "done" ? "Not needed" : "Not yet"}</em>
                </li>
              );
            })}
          </ul>}
          {item.closed && item.doneAt && !issueOnly ? <p suppressHydrationWarning>Closed {day(item.doneAt)}</p> : null}
          {item.reply ? (
            <section className="ct-reply" aria-label="Newest reply">
              <h3>{item.reply.by ?? "Reply"} <span suppressHydrationWarning>{day(item.reply.at)}</span></h3>
              <p>{item.reply.text || "Open the issue to read it."}</p>
              {item.issueUrl ? <a href={item.issueUrl} target="_blank" rel="noreferrer">{item.reply.open && next.group !== "done" ? "Answer on drupal.org" : "Open on drupal.org"}<ArrowUpRight aria-hidden="true" /></a> : null}
            </section>
          ) : null}
        </aside>
      </div>

      <div className="cd-foot"><Button variant="ghost" onClick={() => setRemoving(true)}><Trash2 aria-hidden="true" />Remove from table</Button></div>

      {editing ? <ContributionForm saved={item} onClose={() => setEditing(false)} /> : null}
      <ConfirmationDialog
        open={removing}
        title="Remove this contribution?"
        description="Its drafts and notes are deleted. This can't be undone. Nothing changes on drupal.org or your Mac."
        confirmLabel="Remove"
        destructive
        onCancel={() => setRemoving(false)}
        onConfirm={remove}
      />
    </div>
  );
}
