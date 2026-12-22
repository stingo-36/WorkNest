import { format } from "date-fns";
import { CircleCheck, CircleDot, CircleX, CloudUpload, GitMerge, GitPullRequest, Hourglass, Laptop, MessageSquare, MessagesSquare, type LucideIcon } from "lucide-react";

import type { ContributionProgress, ContributionStep, NextStep } from "@/lib/contribution-steps";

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

/** An issue's own three steps, in place of a fix's six: opened, answered, closed. */
export function IssueTicks({ item, next, dateFormat }: { item: ContributionProgress & { doneAt: string | null }; next: NextStep; dateFormat: string }) {
  const done = next.group === "done";
  const ticks: Array<{ label: string; icon: LucideIcon; at: string | null; todo: string }> = [
    { label: "Issue opened", icon: CircleDot, at: item.reportedAt, todo: "" },
    { label: "Got a reply", icon: STEP_ICON.replied, at: item.dates.replied, todo: done ? "None" : "Waiting" },
    { label: "Closed", icon: CircleCheck, at: item.doneAt, todo: done ? "Done" : "Not yet" },
  ];
  return (
    <ul className="ct-ticks" aria-label="Steps">
      {ticks.map(({ label, icon: Icon, at, todo }) => (
        <li key={label} data-done={at || (label === "Closed" && done) ? true : undefined}>
          <span><Icon aria-hidden="true" /></span>
          <b>{label}</b>
          <em suppressHydrationWarning>{at ? format(new Date(at), dateFormat) : todo}</em>
        </li>
      ))}
    </ul>
  );
}
