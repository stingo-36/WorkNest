/**
 * The steps a Contribution goes through, and what comes next. Shared by the
 * board, the details page and the server, so "Your turn" means one thing.
 */

export const CONTRIBUTION_STEP_KEYS = ["fixed", "pushed", "opened", "commented", "replied", "merged"] as const;
export type ContributionStep = (typeof CONTRIBUTION_STEP_KEYS)[number];

export const CONTRIBUTION_STEPS: Array<{ key: ContributionStep; label: string; column: string; next: string }> = [
  { key: "fixed", label: "Fixed locally", column: "Fixed locally", next: "Finish the fix" },
  { key: "pushed", label: "Committed and pushed", column: "Pushed", next: "Push the branch" },
  { key: "opened", label: "Merge request opened", column: "Merge request", next: "Open a merge request" },
  { key: "commented", label: "Comment posted", column: "Comment", next: "Post your comment" },
  { key: "replied", label: "Got a reply", column: "Reply", next: "Waiting for a reply" },
  { key: "merged", label: "Merged", column: "Merged", next: "Waiting for a merge" },
];

export type ContributionProgress = {
  steps: Record<ContributionStep, boolean>;
  /** When each step happened (ISO), null when it hasn't. Replied: the newest reply. */
  dates: Record<ContributionStep, string | null>;
  closed: boolean;
  /** When the owner opened the issue themself (ISO), else null. */
  reportedAt: string | null;
  /** Changed files not committed, and commits not pushed, at the last Mac check. */
  uncommitted: number;
  unpushed: number;
  /** The newest reply from somebody else. `open`: the user hasn't commented or pushed since. */
  reply: { by: string | null; text: string; at: string; open: boolean } | null;
  /** What the issue on drupal.org says, when it changes whose turn it is. */
  issueState: IssueState | null;
};

/** work: changes asked for. ready: reviewed, a maintainer can merge it. closed: no longer open. */
export type IssueState = "work" | "ready" | "closed";

/** replied: somebody answered. you: something is left for the owner. wait: it's with the others. done: merged or closed. */
export type ContributionGroup = "replied" | "you" | "wait" | "done";

/** `step` is the one it's about; none once it's merged or closed. */
export type NextStep = { group: ContributionGroup; label: string; step?: ContributionStep; closed?: boolean };

/** An issue the owner opened, with no fix of theirs yet: only its replies and its end count. */
export function isIssueOnly({ reportedAt, steps }: Pick<ContributionProgress, "reportedAt" | "steps">): boolean {
  return reportedAt !== null && !steps.fixed && !steps.pushed && !steps.opened && !steps.merged;
}

export function nextStep(row: ContributionProgress): NextStep {
  const { steps, closed, uncommitted, unpushed, reply, issueState } = row;
  if (isIssueOnly(row)) {
    if (closed || issueState === "closed") return { group: "done", label: "Issue closed", closed: true };
    if (issueState === "work") return { group: "you", label: "Changes asked for", step: "replied" };
    if (steps.replied && reply?.open) return { group: "replied", label: reply.by ? `${reply.by} replied` : "Read the reply", step: "replied" };
    return { group: "wait", label: steps.replied ? "Waiting for an answer" : "Waiting for a reply", step: "replied" };
  }
  if (steps.merged) return { group: "done", label: "Nothing left" };
  if (closed) return { group: "done", label: "Closed without merging", closed: true };
  if (issueState === "closed") return { group: "done", label: "Issue closed", closed: true };
  // Work carried on after the push: the reviewer can't see it yet.
  if (steps.pushed && uncommitted + unpushed > 0) return { group: "you", label: "Push your new changes", step: "pushed" };
  if (issueState === "work" && steps.opened) return { group: "you", label: "Changes asked for", step: "replied" };
  if (issueState === "ready" && steps.opened) return { group: "wait", label: "Ready to merge", step: "merged" };
  if (steps.replied && reply?.open) return { group: "replied", label: reply.by ? `${reply.by} replied` : "Read the reply", step: "replied" };
  const step = CONTRIBUTION_STEPS.find(({ key }) => !steps[key])!;
  // Answered their reply: it's with them again.
  if (step.key === "merged") return { group: "wait", label: "Waiting for an answer", step: "merged" };
  return { group: step.key === "replied" ? "wait" : "you", label: step.next, step: step.key };
}

/** The day of the newest thing that happened on it (ISO). */
export function lastActivity({ dates, reportedAt }: Pick<ContributionProgress, "dates" | "reportedAt">): string | null {
  return [reportedAt, ...Object.values(dates)].reduce<string | null>((last, at) => (at && (!last || at > last) ? at : last), null);
}

/** The headings the list is grouped under, in the order they need attention. */
export const CONTRIBUTION_STATUSES = [
  { key: "replied", label: "Someone replied" },
  { key: "you", label: "Your turn" },
  { key: "wait", label: "Waiting for others" },
  { key: "merged", label: "Merged" },
  { key: "closed", label: "Closed" },
] as const;

export function statusOf(next: NextStep): (typeof CONTRIBUTION_STATUSES)[number]["key"] {
  return next.group === "done" ? (next.closed ? "closed" : "merged") : next.group;
}

/** "2 files not committed, 1 commit not pushed", or null when everything is pushed. */
export function localWork({ uncommitted, unpushed }: Pick<ContributionProgress, "uncommitted" | "unpushed">): string | null {
  const parts = [
    uncommitted ? `${uncommitted} ${uncommitted === 1 ? "file" : "files"} not committed` : null,
    unpushed ? `${unpushed} ${unpushed === 1 ? "commit" : "commits"} not pushed` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}
