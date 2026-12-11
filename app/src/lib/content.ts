import "server-only";

import { prisma } from "@/lib/prisma";
import { resourceTypeKey } from "@/lib/resource-types";

/**
 * Resources — deliberately lean CRUD.
 *
 * Same rule as everywhere else: userId is in every WHERE clause, and writes
 * use `updateMany`/`deleteMany` with `{ id, userId }` so a hostile id from the
 * client silently matches zero rows instead of touching someone else's data.
 */

export type ResourceInput = {
  title: string;
  description?: string;
  type?: string;
  url?: string | null;
  content?: string;
  tags?: string[];
};

/**
 * Moves every resource whose type reads as one of `from` onto `into` (same key
 * = same type, so "Website" and "Websites" both move) and returns what moved,
 * so the caller can offer Undo. The type list itself is the caller's job.
 */
export async function mergeResourceTypes(userId: string, from: string[], into: string) {
  const fromKeys = new Set(from.map(resourceTypeKey).filter((key) => key !== resourceTypeKey(into)));
  const rows = await prisma.resource.findMany({ where: { userId }, select: { id: true, type: true } });
  const moves = rows.filter((row) => fromKeys.has(resourceTypeKey(row.type))).map((row) => ({ resourceId: row.id, type: row.type }));
  if (moves.length) {
    await prisma.resource.updateMany({ where: { userId, id: { in: moves.map((move) => move.resourceId) } }, data: { type: into } });
  }
  return { moves, fromKeys };
}

/** Undo for `mergeResourceTypes`: each resource back on its old type. */
export async function restoreResourceTypes(userId: string, moves: Array<{ resourceId: string; type: string }>) {
  await prisma.$transaction(moves.map((move) => prisma.resource.updateMany({ where: { id: move.resourceId, userId }, data: { type: move.type } })));
}

/** A resource of this user's with the same link (a trailing "/" ignored), for the Add form's duplicate check. */
export async function findResourceByUrl(userId: string, url: string) {
  const bare = url.trim().replace(/\/+$/, "");
  return prisma.resource.findFirst({
    where: { userId, url: { in: [bare, `${bare}/`] } },
    select: { id: true, title: true, type: true },
  });
}

export async function createResource(userId: string, input: ResourceInput) {
  return prisma.resource.create({
    data: {
      userId,
      title: input.title,
      description: input.description ?? "",
      type: input.type ?? "Other",
      url: input.url || null,
      content: input.content ?? "",
      tags: input.tags ?? [],
    },
  });
}

export async function updateResource(
  userId: string,
  resourceId: string,
  input: Partial<ResourceInput>,
) {
  const result = await prisma.resource.updateMany({
    where: { id: resourceId, userId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.url !== undefined ? { url: input.url || null } : {}),
      ...(input.content !== undefined ? { content: input.content } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
    },
  });
  if (result.count === 0) return null;
  return prisma.resource.findFirst({ where: { id: resourceId, userId } });
}

export async function deleteResource(userId: string, resourceId: string) {
  const result = await prisma.resource.deleteMany({
    where: { id: resourceId, userId },
  });
  return result.count > 0;
}

export async function listResources(
  userId: string,
  search?: string,
  type?: string,
  take = 200,
) {
  return prisma.resource.findMany({
    where: {
      userId,
      ...(type ? { type } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: "insensitive" as const } },
              { description: { contains: search, mode: "insensitive" as const } },
              { content: { contains: search, mode: "insensitive" as const } },
              { tags: { has: search } },
            ],
          }
        : {}),
    },
    orderBy: { updatedAt: "desc" },
    take,
  });
}
