import { CircleCheck, CircleX, CloudUpload, GitMerge, GitPullRequest, Hourglass, Laptop, MessageSquare, MessagesSquare, type LucideIcon } from "lucide-react";

import { CONTRIBUTION_STEPS, type ContributionStep, type NextStep } from "@/lib/contribution-steps";

/** One icon per step, the same one everywhere it's named. */
export const STEP_ICON: Record<ContributionStep, LucideIcon> = {
  fixed: Laptop,
  pushed: CloudUpload,
  opened: GitPullRequest,
  commented: MessageSquare,
  replied: MessagesSquare,
  merged: GitMerge,
};

/** A step as its icon: in its own colour when done, grey when not. Says which in words too. With `href` it opens the merge request. */
export function StepIcon({ step, done, href }: { step: ContributionStep; done: boolean; href?: string | null }) {
  const Icon = STEP_ICON[step];
  const label = `${CONTRIBUTION_STEPS.find(({ key }) => key === step)!.label}: ${done ? "done" : "not yet"}`;
  const shared = { className: "ct-icon", "data-step": step, "data-done": done || undefined };
  if (href) {
    return <a {...shared} href={href} target="_blank" rel="noreferrer" aria-label={`${label}. Open merge request`} title="Open merge request"><Icon aria-hidden="true" /></a>;
  }
  return <span {...shared} role="img" aria-label={label} title={label}><Icon aria-hidden="true" /></span>;
}

/** What to do next, with the icon of the step it's about. */
export function NextStepLabel({ next }: { next: NextStep }) {
  const Icon = next.step === "merged" ? Hourglass : next.step ? STEP_ICON[next.step] : next.closed ? CircleX : CircleCheck;
  return (
    <span className="ct-next" data-group={next.group}>
      <Icon aria-hidden="true" />
      {next.label}
    </span>
  );
}
