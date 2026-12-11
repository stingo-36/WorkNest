import type { listFollowUps } from "@/lib/follow-ups";
import type { TrackerEntry } from "@/components/tracker/kit";

/** A Tracker row for the client: dates cross the boundary as ISO strings, due days as "YYYY-MM-DD". */
export function toTrackerEntry(entry: Awaited<ReturnType<typeof listFollowUps>>[number]): TrackerEntry {
  return {
    ...entry,
    dueDate: entry.dueDate ? entry.dueDate.toISOString().slice(0, 10) : null,
    completedAt: entry.completedAt?.toISOString() ?? null,
    archivedAt: entry.archivedAt?.toISOString() ?? null,
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
    updates: entry.updates.map(({ _count, ...update }) => ({
      ...update,
      revisionCount: _count.revisions,
      occurredAt: update.occurredAt.toISOString(),
      editedAt: update.editedAt?.toISOString() ?? null,
      createdAt: update.createdAt.toISOString(),
    })),
  };
}
