import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";

import { prisma } from "@/lib/prisma";
import { DEFAULT_SPRINT, type SprintConfig } from "@/lib/sprint";

export type UserSettings = {
  name: string | null;
  isAdmin: boolean;
  sprint: SprintConfig;
  /** The stored sprint start as "YYYY-MM-DD", or null when using the default. */
  sprintStartKey: string | null;
  ticketsEnabled: boolean;
};

/** Tag for one user's cached settings; updateProfile clears it. */
export const userSettingsTag = (userId: string) => `user-settings:${userId}`;

/**
 * Cached across requests (settings change rarely, and every page reads them).
 * Stores plain strings, because the cache serialises to JSON and would turn a
 * Date into a string. updateProfile clears the tag; the 5 minute expiry only
 * covers a role changed straight in the database.
 */
const readSettingsRow = (userId: string) =>
  unstable_cache(
    async () => {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, role: true, sprintStartDate: true, sprintLengthDays: true, ticketsEnabled: true },
      });
      return {
        name: user?.name ?? null,
        isAdmin: user?.role === "Admin",
        sprintStartKey: user?.sprintStartDate ? user.sprintStartDate.toISOString().slice(0, 10) : null,
        sprintLengthDays: user?.sprintLengthDays ?? null,
        ticketsEnabled: user?.ticketsEnabled ?? true,
      };
    },
    ["user-settings", userId],
    { tags: [userSettingsTag(userId)], revalidate: 300 },
  )();

/** The signed-in user's profile settings. Also memoised per request. */
export const getUserSettings = cache(async (userId: string): Promise<UserSettings> => {
  const row = await readSettingsRow(userId);
  const key = row.sprintStartKey;
  return {
    name: row.name,
    isAdmin: row.isAdmin,
    // Stored as a UTC-midnight @db.Date; the sprint maths works in LOCAL days.
    sprint: {
      anchor: key ? new Date(`${key}T00:00:00`) : DEFAULT_SPRINT.anchor,
      days: row.sprintLengthDays ?? DEFAULT_SPRINT.days,
    },
    sprintStartKey: key,
    ticketsEnabled: row.ticketsEnabled,
  };
});
