"use client";

import { format } from "date-fns";
import { ArrowUpRight, Pencil, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { getContribution } from "@/actions/contributions";
import { CopyButton } from "@/components/contributions/copy-button";
import { IssueTicks, STEP_ICON } from "@/components/contributions/step-icon";
import type { ContributionDetail, ContributionRow } from "@/components/contributions/types";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { CONTRIBUTION_STEPS, isIssueOnly, localWork, nextStep } from "@/lib/contribution-steps";

/**
 * One fix, opened beside the tracks: its links, its six steps and the commit
 * message. To read: changes go through Edit, so a stray click can't tick a step.
 * The rest (problem, comment draft, notes) is on its own page.
 */
export function ContributionPanel({ item, status, onClose, onEdit }: { item: ContributionRow; status: string; onClose: () => void; onEdit: (saved: ContributionDetail) => void }) {
  const [detail, setDetail] = useState<ContributionDetail | null>(null);
  const panel = useRef<HTMLElement>(null);
  const next = nextStep(item);
  const local = item.steps.merged || item.closed ? null : localWork(item);

  useEffect(() => {
    panel.current?.focus();
    let live = true;
    void getContribution({ contributionId: item.id }).then((result) => {
      if (!live) return;
      if (result.ok) setDetail(result.data);
      else toast.error(result.error.message);
    });
    return () => { live = false; };
  }, [item.id]);

  return (
    <aside ref={panel} tabIndex={-1} className="ct-panel" data-status={status} aria-label={`${item.module}: ${item.title}`} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } }}>
      <div className="ct-panel-top">
        <p>{item.module}</p>
        <Button variant="secondary" size="sm" disabled={!detail} onClick={() => { if (detail) onEdit(detail); }}><Pencil aria-hidden="true" />Edit</Button>
        <Button variant="ghost" size="sm" iconOnly aria-label="Close" title="Close" onClick={onClose}><X aria-hidden="true" /></Button>
      </div>
      <h2>{item.title}</h2>
      <p className="ct-links">
        {item.issueUrl ? <a href={item.issueUrl} target="_blank" rel="noreferrer">Issue #{item.issueNumber}<ArrowUpRight aria-hidden="true" /></a> : null}
        {item.mergeRequestUrl ? <a href={item.mergeRequestUrl} target="_blank" rel="noreferrer">Merge request !{item.mergeRequest}<ArrowUpRight aria-hidden="true" /></a> : null}
        <Link href={`/contributions/${item.id}`}>Notes and drafts</Link>
      </p>
      {local ? <p>On your Mac: {local}.</p> : null}

      {item.reply ? (
        <section className="ct-reply" aria-label="Newest reply">
          <h3>{item.reply.by ?? "Reply"} <span>{format(new Date(item.reply.at), "d MMM")}</span></h3>
          {item.reply.text ? <p>{item.reply.text}</p> : null}
          {item.issueUrl ? <a href={item.issueUrl} target="_blank" rel="noreferrer">{item.reply.open && next.group !== "done" ? "Answer on drupal.org" : "Open on drupal.org"}<ArrowUpRight aria-hidden="true" /></a> : null}
        </section>
      ) : null}

      {isIssueOnly(item) ? <IssueTicks item={item} next={next} dateFormat="d MMM" /> : <ul className="ct-ticks" aria-label="Steps">
        {CONTRIBUTION_STEPS.map(({ key, label }) => {
          const Icon = STEP_ICON[key];
          const done = item.steps[key];
          return (
            <li key={key} data-done={done || undefined} data-next={(next.group !== "done" && next.step === key) || undefined}>
              <span><Icon aria-hidden="true" /></span>
              <b>{label}</b>
              <em>{key === "replied" && next.group === "replied" ? `New, ${format(new Date(item.reply!.at), "d MMM")}` : done ? format(new Date(item.dates[key]!), "d MMM") : next.group === "done" ? "Not needed" : next.step === key ? (next.group === "wait" ? "Waiting" : "Next") : "Not yet"}</em>
            </li>
          );
        })}
      </ul>}

      {detail?.commitMessage ? (
        <div className="ct-code">
          <div><h3>Commit message</h3><CopyButton text={detail.commitMessage} label="Copy the commit message" /></div>
          <code>{detail.commitMessage}</code>
        </div>
      ) : null}
      {item.branch ? <div className="ct-code"><h3>Branch</h3><code>{item.branch}</code></div> : null}
    </aside>
  );
}
