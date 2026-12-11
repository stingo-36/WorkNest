"use client";

import { format } from "date-fns";
import { ChevronLeft, ExternalLink, GitPullRequest, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { removeContribution } from "@/actions/contributions";
import { ContributionForm } from "@/components/contributions/contribution-form";
import { CopyButton } from "@/components/contributions/copy-button";
import { NextStepLabel, StepIcon } from "@/components/contributions/step-icon";
import type { ContributionDetail } from "@/components/contributions/types";
import { useRefreshOnReturn } from "@/components/contributions/use-refresh-on-return";
import { outlinePill, primaryPill } from "@/components/shell/page-head";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { toast } from "@/components/ui/toast";
import { CONTRIBUTION_STEPS, localWork, nextStep } from "@/lib/contribution-steps";

/** One contribution to read: what was wrong, the drafts to paste, and its six steps. Edit changes it. */
export function ContributionDetails({ contribution: item }: { contribution: ContributionDetail }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  useRefreshOnReturn();

  const local = item.steps.merged || item.closed ? null : localWork(item);

  async function remove() {
    const result = await removeContribution({ contributionId: item.id });
    if (!result.ok) { setRemoving(false); toast.error(result.error.message); return; }
    router.push("/contributions");
  }

  return (
    <div className="tk-focus flex w-full min-w-0 flex-col gap-6">
      <Link href="/contributions" className="inline-flex min-h-11 items-center gap-1 self-start text-md font-semibold text-accent-text hover:underline">
        <ChevronLeft className="size-4" aria-hidden="true" />
        Contributions
      </Link>

      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 flex-[1_1_24rem] flex-col gap-1">
          <p className="text-sm font-semibold text-text-muted">{item.module}{item.issueNumber ? `, issue #${item.issueNumber}` : ""}</p>
          <h1 className="page-title [overflow-wrap:anywhere]">{item.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {item.issueUrl ? <a href={item.issueUrl} target="_blank" rel="noreferrer" className={outlinePill}><ExternalLink aria-hidden="true" />Open issue</a> : null}
          {item.mergeRequestUrl ? <a href={item.mergeRequestUrl} target="_blank" rel="noreferrer" className={outlinePill}><GitPullRequest aria-hidden="true" />Open !{item.mergeRequest}</a> : null}
          <button type="button" className={primaryPill} onClick={() => setEditing(true)}><Pencil aria-hidden="true" />Edit</button>
        </div>
      </header>

      <div className="ct-detail">
        <div className="flex min-w-0 flex-col gap-6">
          <TextCard title="Problem and fix" text={item.problem} />
          <TextCard title="Issue comment" text={item.commentDraft} copy="Copy the issue comment" />
          <TextCard title="Commit message" text={item.commitMessage} copy="Copy the commit message" />
          <TextCard title="Your notes" text={item.notes} />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Card title="Progress">
            <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-md"><NextStepLabel next={nextStep(item)} /></p>
            {local ? <p className="ct-local">On your Mac: {local}</p> : null}
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {CONTRIBUTION_STEPS.map(({ key, label }) => (
                <li key={key} className="flex items-center gap-3 text-md text-text">
                  <StepIcon step={key} done={item.steps[key]} />
                  <span aria-hidden="true" className={item.steps[key] ? undefined : "text-text-muted"}>{label}</span>
                  {item.dates[key] ? <time dateTime={item.dates[key]} className="ml-auto shrink-0 text-base text-text-muted" suppressHydrationWarning>{format(new Date(item.dates[key]), "d MMM yyyy")}</time> : null}
                </li>
              ))}
            </ul>
            {item.closed && item.doneAt ? <p className="m-0 text-base text-text-muted" suppressHydrationWarning>Closed {format(new Date(item.doneAt), "d MMM yyyy")}</p> : null}
          </Card>

          {item.reply ? (
            <Card title={item.reply.by ? `Newest reply, from ${item.reply.by}` : "Newest reply"}>
              <time dateTime={item.reply.at} className="text-base text-text-muted" suppressHydrationWarning>{format(new Date(item.reply.at), "d MMM yyyy")}</time>
              <p className="m-0 text-md leading-relaxed whitespace-pre-wrap text-text [overflow-wrap:anywhere]">{item.reply.text || "Open the issue to read it."}</p>
            </Card>
          ) : null}

          {item.folder || item.branch ? (
            <Card title="Where the fix is">
              <dl className="m-0 flex flex-col gap-3 text-md [&_dd]:m-0 [&_dd]:[overflow-wrap:anywhere] [&_dt]:text-sm [&_dt]:text-text-muted">
                {item.folder ? <div><dt>Folder on your Mac</dt><dd>{item.folder}</dd></div> : null}
                {item.branch ? <div><dt>Branch</dt><dd>{item.branch}</dd></div> : null}
              </dl>
            </Card>
          ) : null}

          <div><Button variant="ghost" onClick={() => setRemoving(true)}><Trash2 aria-hidden="true" />Remove from table</Button></div>
        </div>
      </div>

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

function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="ct-card">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function TextCard({ title, text, copy }: { title: string; text: string; copy?: string }) {
  return (
    <Card title={title} action={copy && text ? <CopyButton text={text} label={copy} /> : null}>
      {text
        ? <p className="m-0 text-md leading-relaxed whitespace-pre-wrap text-text [overflow-wrap:anywhere]">{text}</p>
        : <p className="m-0 text-md text-text-muted">Nothing here yet. Use Edit to add it.</p>}
    </Card>
  );
}
