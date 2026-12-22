import type { ContributionProgress } from "@/lib/contribution-steps";

/** Mirrors of lib/contributions.ts, lib/mac-check.ts and lib/drupal-check.ts views (those modules are server-only). */
export type ContributionRow = ContributionProgress & {
  id: string;
  module: string;
  title: string;
  issueNumber: number | null;
  issueUrl: string | null;
  mergeRequest: number | null;
  mergeRequestUrl: string | null;
  branch: string | null;
  /** When it was merged or closed (ISO). */
  doneAt: string | null;
};

export type ContributionDetail = ContributionRow & {
  problem: string;
  commentDraft: string;
  commitMessage: string;
  notes: string;
  writeUp: string;
  folder: string | null;
  fromMac: boolean;
};

export type MacConnectionView = { createdAt: string; lastCheckedAt: string | null };

export type DrupalAccountView = { username: string; checkedAt: string | null };
