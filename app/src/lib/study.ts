import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Study timeline (/study, 2026-12-18): subjects, each a path of chapters that ends
 * at a checkpoint (an exam or deadline). Chapters link to the user's own Notes pages
 * and Resources. Same isolation rule as everywhere: userId in every WHERE, single-row
 * writes via updateMany/deleteMany on `{ id, userId }`, and both ends of a link must
 * belong to the user.
 */

type SubjectFields = {
  name: string;
  color: string;
  checkpointLabel?: string | null;
  checkpointDate: Date | null;
};

/** A link to a page of a trashed notebook is kept but not shown. */
const LIVE_LINK = {
  OR: [{ resourceId: { not: null } }, { notePage: { section: { note: { deletedAt: null } } } }],
} satisfies Prisma.StudyChapterLinkWhereInput;

const SUBJECT_FIELDS = {
  id: true,
  name: true,
  color: true,
  checkpointLabel: true,
  checkpointDate: true,
} as const;

/** The overview: every subject with its chapters, and how many pages and resources hang off it. */
export async function listStudySubjects(userId: string) {
  const subjects = await prisma.studySubject.findMany({
    where: { userId },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    select: {
      ...SUBJECT_FIELDS,
      chapters: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          title: true,
          finishedAt: true,
          links: { where: LIVE_LINK, select: { notePageId: true, resourceId: true } },
        },
      },
    },
  });
  return subjects.map(({ chapters, ...subject }) => ({
    ...subject,
    chapters: chapters.map((c) => ({ id: c.id, title: c.title, finished: c.finishedAt !== null })),
    pageCount: chapters.reduce((n, c) => n + c.links.filter((l) => l.notePageId).length, 0),
    resourceCount: chapters.reduce((n, c) => n + c.links.filter((l) => l.resourceId).length, 0),
  }));
}

/** One subject with every chapter and what each links to. */
export async function getStudySubject(userId: string, subjectId: string) {
  return prisma.studySubject.findFirst({
    where: { id: subjectId, userId },
    select: {
      ...SUBJECT_FIELDS,
      chapters: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          title: true,
          finishedAt: true,
          links: {
            where: LIVE_LINK,
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              notePage: { select: { id: true, title: true, section: { select: { title: true, note: { select: { id: true, title: true } } } } } },
              resource: { select: { id: true, title: true, type: true, url: true } },
            },
          },
        },
      },
    },
  });
}

/** Pages a chapter can link to: live notebooks only, recently edited first. */
export async function listNotePageChoices(userId: string) {
  return prisma.notePage.findMany({
    where: { section: { note: { userId, deletedAt: null } } },
    orderBy: { updatedAt: "desc" },
    take: 500,
    select: { id: true, title: true, section: { select: { title: true, note: { select: { id: true, title: true } } } } },
  });
}

/** Resources a chapter can link to, recently edited first. */
export async function listResourceChoices(userId: string) {
  return prisma.resource.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 500,
    select: { id: true, title: true, type: true },
  });
}

export async function createStudySubject(userId: string, data: SubjectFields & { chapters: string[] }) {
  const last = await prisma.studySubject.aggregate({ where: { userId }, _max: { order: true } });
  return prisma.studySubject.create({
    data: {
      userId,
      name: data.name,
      color: data.color,
      checkpointLabel: data.checkpointLabel ?? null,
      checkpointDate: data.checkpointDate,
      order: (last._max.order ?? -1) + 1,
      chapters: { create: data.chapters.map((title, order) => ({ userId, title, order })) },
    },
    select: { id: true },
  });
}

export async function updateStudySubject(userId: string, subjectId: string, data: SubjectFields) {
  const { count } = await prisma.studySubject.updateMany({
    where: { id: subjectId, userId },
    data: {
      name: data.name,
      color: data.color,
      checkpointLabel: data.checkpointLabel ?? null,
      checkpointDate: data.checkpointDate,
    },
  });
  return count > 0;
}

/** Removes its chapters and their links too; the linked pages and resources stay. */
export async function deleteStudySubject(userId: string, subjectId: string) {
  const { count } = await prisma.studySubject.deleteMany({ where: { id: subjectId, userId } });
  return count > 0;
}

/** Adds chapters at the end of the path. Returns false when the subject isn't the user's. */
export async function addStudyChapters(userId: string, subjectId: string, titles: string[]) {
  const subject = await prisma.studySubject.findFirst({ where: { id: subjectId, userId }, select: { id: true } });
  if (!subject) return false;
  const last = await prisma.studyChapter.aggregate({ where: { subjectId }, _max: { order: true } });
  const start = (last._max.order ?? -1) + 1;
  await prisma.studyChapter.createMany({
    data: titles.map((title, i) => ({ userId, subjectId, title, order: start + i })),
  });
  return true;
}

/** The chapter's subject, or null when the chapter isn't the user's. */
async function ownChapter(userId: string, chapterId: string) {
  return prisma.studyChapter.findFirst({ where: { id: chapterId, userId }, select: { id: true, subjectId: true, order: true } });
}

export async function renameStudyChapter(userId: string, chapterId: string, title: string) {
  const chapter = await ownChapter(userId, chapterId);
  if (!chapter) return null;
  await prisma.studyChapter.updateMany({ where: { id: chapterId, userId }, data: { title } });
  return chapter.subjectId;
}

export async function deleteStudyChapter(userId: string, chapterId: string) {
  const chapter = await ownChapter(userId, chapterId);
  if (!chapter) return null;
  await prisma.studyChapter.deleteMany({ where: { id: chapterId, userId } });
  return chapter.subjectId;
}

/** Swaps the chapter with its neighbour. At either end it stays where it is. */
export async function moveStudyChapter(userId: string, chapterId: string, direction: "up" | "down") {
  const chapter = await ownChapter(userId, chapterId);
  if (!chapter) return null;
  const neighbour = await prisma.studyChapter.findFirst({
    where: { subjectId: chapter.subjectId, userId, order: direction === "up" ? { lt: chapter.order } : { gt: chapter.order } },
    orderBy: { order: direction === "up" ? "desc" : "asc" },
    select: { id: true, order: true },
  });
  if (neighbour) {
    await prisma.$transaction([
      prisma.studyChapter.updateMany({ where: { id: chapter.id, userId }, data: { order: neighbour.order } }),
      prisma.studyChapter.updateMany({ where: { id: neighbour.id, userId }, data: { order: chapter.order } }),
    ]);
  }
  return chapter.subjectId;
}

export async function setStudyChapterFinished(userId: string, chapterId: string, finished: boolean) {
  const chapter = await ownChapter(userId, chapterId);
  if (!chapter) return null;
  await prisma.studyChapter.updateMany({ where: { id: chapterId, userId }, data: { finishedAt: finished ? new Date() : null } });
  return chapter.subjectId;
}

/**
 * Attaches a Notes page or a Resource. Linking the same thing twice is a no-op.
 * Returns the subject id, "missing" when the page or resource isn't the user's, or
 * null when the chapter isn't.
 */
export async function linkStudyChapter(userId: string, chapterId: string, kind: "page" | "resource", targetId: string) {
  const chapter = await ownChapter(userId, chapterId);
  if (!chapter) return null;

  const target =
    kind === "page"
      ? await prisma.notePage.findFirst({ where: { id: targetId, section: { note: { userId, deletedAt: null } } }, select: { id: true } })
      : await prisma.resource.findFirst({ where: { id: targetId, userId }, select: { id: true } });
  if (!target) return "missing" as const;

  const ref = kind === "page" ? { notePageId: target.id } : { resourceId: target.id };
  const existing = await prisma.studyChapterLink.findFirst({ where: { chapterId, userId, ...ref }, select: { id: true } });
  if (!existing) await prisma.studyChapterLink.create({ data: { userId, chapterId, ...ref } });
  return chapter.subjectId;
}

/** Removes the link only; the page or resource itself stays. */
export async function unlinkStudyChapter(userId: string, linkId: string) {
  const link = await prisma.studyChapterLink.findFirst({ where: { id: linkId, userId }, select: { chapter: { select: { subjectId: true } } } });
  if (!link) return null;
  await prisma.studyChapterLink.deleteMany({ where: { id: linkId, userId } });
  return link.chapter.subjectId;
}
