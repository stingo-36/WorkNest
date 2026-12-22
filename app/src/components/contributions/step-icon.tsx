import { CircleCheck, CircleX, CloudUpload, GitMerge, GitPullRequest, Hourglass, Laptop, MessageSquare, MessagesSquare, type LucideIcon } from "lucide-react";

import type { ContributionStep, NextStep } from "@/lib/contribution-steps";

/** One icon per step, the same one everywhere it's named. */
export const STEP_ICON: Record<ContributionStep, LucideIcon> = {
  fixed: Laptop,
  pushed: CloudUpload,
  opened: GitPullRequest,
  commented: MessageSquare,
  replied: MessagesSquare,
  merged: GitMerge,
};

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
