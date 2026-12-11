"use client";

import { useSyncExternalStore } from "react";

import type { WorkflowStatus } from "@/lib/workflow-status";

/**
 * Unsaved text on the Work Logs page, per day. Kept outside React and mirrored
 * to sessionStorage, so switching days, stepping to another sprint or reloading
 * the tab never loses what was typed. Keyed by user: another account signed in
 * on the same tab starts clean.
 */
export type DayDraft = {
  /** The saved text this was written on top of. */
  base: string;
  text: string;
  /** Statuses picked by hand, by ticket key. */
  statuses: Record<string, WorkflowStatus>;
};

type Drafts = Record<string, DayDraft>;

const NONE: Drafts = {};
const cache = new Map<string, Drafts>();
const listeners = new Set<() => void>();
const storageKey = (userId: string) => `worknest:day-drafts:${userId}`;

function read(userId: string): Drafts {
  const known = cache.get(userId);
  if (known) return known;
  let drafts = NONE;
  try {
    drafts = JSON.parse(window.sessionStorage.getItem(storageKey(userId)) ?? "{}") as Drafts;
  } catch {
    // Blocked or corrupt storage: start empty; drafts still live in memory.
  }
  cache.set(userId, drafts);
  return drafts;
}

/** Pass null to drop a day's draft. */
export function setDayDraft(userId: string, date: string, draft: DayDraft | null) {
  const next = { ...read(userId) };
  if (draft) next[date] = draft;
  else delete next[date];
  cache.set(userId, next);
  try {
    window.sessionStorage.setItem(storageKey(userId), JSON.stringify(next));
  } catch {
    // Memory still has it for this visit.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useDayDrafts(userId: string): Drafts {
  return useSyncExternalStore(subscribe, () => read(userId), () => NONE);
}
