import "server-only";

import { prisma } from "@/lib/prisma";

/**
 * Where a note's artifacts (whole HTML pages) are kept. Pages point at them by id
 * from their TipTap JSON: `{ type: "artifact", attrs: { artifactId, title, size } }`.
 */

/** How long a file no page uses is kept: long enough to still be in an unsaved edit. */
const UNUSED_DAYS = 7;

export async function addNoteArtifact(userId: string, data: { title: string; html: string }) {
  const created = await prisma.noteArtifact.create({
    data: { userId, title: data.title, html: data.html, size: Buffer.byteLength(data.html) },
    select: { id: true, title: true, size: true },
  });
  await pruneUnusedArtifacts(userId);
  return created;
}

/** The owner's artifact, to show. */
export async function getNoteArtifact(userId: string, artifactId: string) {
  return prisma.noteArtifact.findFirst({ where: { id: artifactId, userId }, select: { html: true } });
}

/** An artifact seen through a note's public link: only one that a page of that note really shows. */
export async function getSharedArtifact(token: string, artifactId: string) {
  const [artifact] = await prisma.$queryRaw<{ html: string }[]>`
    SELECT a."html" FROM "Note" n
    JOIN "NoteArtifact" a ON a."userId" = n."userId" AND a."id" = ${artifactId}
    WHERE n."shareToken" = ${token} AND n."deletedAt" IS NULL
      AND EXISTS (
        SELECT 1 FROM "NotePage" p
        JOIN "NoteSection" s ON s."id" = p."sectionId"
        WHERE s."noteId" = n."id" AND p."content"::text LIKE '%"' || a."id" || '"%'
      )`;
  return artifact ?? null;
}

/**
 * Deletes this user's artifacts that no page points at any more — replaced,
 * removed, or uploaded and never saved. Pages of notes in the trash still count,
 * so restoring a note brings its artifacts back with it.
 */
async function pruneUnusedArtifacts(userId: string) {
  const before = new Date(Date.now() - UNUSED_DAYS * 86_400_000);
  await prisma.$executeRaw`
    DELETE FROM "NoteArtifact" a
    WHERE a."userId" = ${userId} AND a."createdAt" < ${before}
      AND NOT EXISTS (
        SELECT 1 FROM "NotePage" p
        JOIN "NoteSection" s ON s."id" = p."sectionId"
        JOIN "Note" n ON n."id" = s."noteId"
        WHERE n."userId" = ${userId} AND p."content"::text LIKE '%' || a."id" || '%'
      )`;
}
