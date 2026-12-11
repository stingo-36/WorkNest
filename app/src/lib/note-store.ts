import "server-only";

import { randomBytes } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { NoteDetail, NoteInput, NoteSummary } from "@/lib/notes";

/**
 * Notes data layer — Note -> Section -> Page (see `lib/notes.ts`).
 *
 * Same house rule as everywhere else: `userId` is in every WHERE clause, and a
 * write scoped by an id from the client is additionally checked against the
 * ids that really belong to that note, so a hostile id matches nothing rather
 * than moving someone else's page into your notebook.
 */

const asJson = (content: unknown) => content as Prisma.InputJsonValue;

const TREE_SELECT = {
  id: true,
  title: true,
  description: true,
  iconName: true,
  iconLibrary: true,
  favorite: true,
  createdAt: true,
  updatedAt: true,
  sections: {
    orderBy: { order: "asc" },
    select: {
      id: true,
      title: true,
      order: true,
      pages: {
        orderBy: { order: "asc" },
        select: { id: true, title: true, content: true, order: true },
      },
    },
  },
} satisfies Prisma.NoteSelect;

/** The list view. Page bodies are never loaded here — they can be huge. */
export async function listNotes(userId: string): Promise<NoteSummary[]> {
  return prisma.note.findMany({
    where: { userId, deletedAt: null },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      description: true,
      iconName: true,
      iconLibrary: true,
      favorite: true,
      sharedAt: true,
      createdAt: true,
      updatedAt: true,
      sections: {
        orderBy: { order: "asc" },
        select: { id: true, title: true, pages: { orderBy: { order: "asc" }, select: { id: true, title: true } } },
      },
    },
  });
}

export async function getNote(
  userId: string,
  noteId: string,
): Promise<NoteDetail | null> {
  return prisma.note.findFirst({
    where: { id: noteId, userId, deletedAt: null },
    select: TREE_SELECT,
  });
}

/** Creates the note and its whole tree in one transaction. */
export async function createNote(userId: string, data: NoteInput) {
  return prisma.$transaction(async (tx) => {
    const note = await tx.note.create({
      data: {
        userId,
        title: data.title,
        description: data.description || null,
        iconName: data.iconName || null,
        iconLibrary: data.iconLibrary || null,
      },
      select: { id: true },
    });

    for (const section of data.sections) {
      const created = await tx.noteSection.create({
        data: { noteId: note.id, title: section.title, order: section.order },
        select: { id: true },
      });

      if (section.pages.length === 0) continue;

      await tx.notePage.createMany({
        data: section.pages.map((page) => ({
          sectionId: created.id,
          title: page.title,
          content: asJson(page.content),
          order: page.order,
        })),
      });
    }

    return note.id;
  });
}

/**
 * Replaces the note's tree with what the editor posted.
 *
 * Returns `false` when the note is not this user's. Sections and pages the
 * editor dropped are deleted for good — pages cascade with their section.
 */
export async function updateNote(
  userId: string,
  noteId: string,
  data: NoteInput,
  /**
   * When the editor was opened. Sections and pages added since then (Claude can
   * add them) are missing from what it posts because it never saw them, not
   * because they were removed, so they are kept.
   */
  openedAt?: Date,
): Promise<boolean> {
  const seen = openedAt ? { createdAt: { lte: openedAt } } : {};
  return prisma.$transaction(async (tx) => {
    const existing = await tx.note.findFirst({
      where: { id: noteId, userId, deletedAt: null },
      select: { id: true, sections: { select: { id: true, pages: { select: { id: true } } } } },
    });
    if (!existing) return false;

    await tx.note.update({
      where: { id: existing.id },
      data: {
        title: data.title,
        description: data.description || null,
        iconName: data.iconName || null,
        iconLibrary: data.iconLibrary || null,
      },
    });

    // Ids the client sent are only honoured if they really belong to this note.
    const ownedSectionIds = new Set(existing.sections.map((s) => s.id));
    const ownedPageIds = new Set(
      existing.sections.flatMap((s) => s.pages.map((p) => p.id)),
    );

    const keptSectionIds = data.sections
      .map((section) => section.id)
      .filter((id): id is string => Boolean(id && ownedSectionIds.has(id)));

    await tx.noteSection.deleteMany({
      where: { noteId: existing.id, id: { notIn: keptSectionIds }, ...seen },
    });

    for (const section of data.sections) {
      const sectionId =
        section.id && ownedSectionIds.has(section.id) ? section.id : null;

      const saved = sectionId
        ? await tx.noteSection.update({
            where: { id: sectionId },
            data: { title: section.title, order: section.order },
            select: { id: true },
          })
        : await tx.noteSection.create({
            data: {
              noteId: existing.id,
              title: section.title,
              order: section.order,
            },
            select: { id: true },
          });

      const keptPageIds = section.pages
        .map((page) => page.id)
        .filter((id): id is string => Boolean(id && ownedPageIds.has(id)));

      await tx.notePage.deleteMany({
        where: { sectionId: saved.id, id: { notIn: keptPageIds }, ...seen },
      });

      for (const page of section.pages) {
        const pageId = page.id && ownedPageIds.has(page.id) ? page.id : null;

        if (pageId) {
          // `updateMany` scopes to this section, so a page cannot be stolen.
          const moved = await tx.notePage.updateMany({
            where: { id: pageId, sectionId: saved.id },
            data: {
              title: page.title,
              content: asJson(page.content),
              order: page.order,
            },
          });
          if (moved.count > 0) continue;
        }

        await tx.notePage.create({
          data: {
            sectionId: saved.id,
            title: page.title,
            content: asJson(page.content),
            order: page.order,
          },
        });
      }
    }

    return true;
  });
}

/** Every notebook with its section names, for choosing where something goes. */
export async function listNotebookOutline(userId: string) {
  return prisma.note.findMany({
    where: { userId, deletedAt: null },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, sections: { orderBy: { order: "asc" }, select: { id: true, title: true } } },
  });
}

/** Adds a page to the end of a section, or of a new section. The page's id, or null when the place isn't this user's. */
export async function addNotePage(
  userId: string,
  noteId: string,
  section: { id: string } | { title: string },
  page: { title: string; content: unknown },
): Promise<string | null> {
  return prisma.$transaction(async (tx) => {
    // Also claims the note, so two pages added at once don't take the same place.
    const note = await tx.note.updateMany({ where: { id: noteId, userId, deletedAt: null }, data: { updatedAt: new Date() } });
    if (note.count === 0) return null;

    let sectionId: string;
    if ("id" in section) {
      const found = await tx.noteSection.findFirst({ where: { id: section.id, noteId }, select: { id: true } });
      if (!found) return null;
      sectionId = found.id;
    } else {
      const last = await tx.noteSection.aggregate({ where: { noteId }, _max: { order: true } });
      const created = await tx.noteSection.create({ data: { noteId, title: section.title, order: (last._max.order ?? -1) + 1 }, select: { id: true } });
      sectionId = created.id;
    }

    const last = await tx.notePage.aggregate({ where: { sectionId }, _max: { order: true } });
    const created = await tx.notePage.create({
      data: { sectionId, title: page.title, content: asJson(page.content), order: (last._max.order ?? -1) + 1 },
      select: { id: true },
    });
    return created.id;
  });
}

/** Replaces one page's body (notes written beside an artifact). False when the page isn't this user's. */
export async function updateNotePageContent(userId: string, noteId: string, pageId: string, content: unknown) {
  return prisma.$transaction(async (tx) => {
    const note = { id: noteId, userId, deletedAt: null };
    const saved = await tx.notePage.updateMany({
      where: { id: pageId, section: { note } },
      data: { content: asJson(content) },
    });
    if (saved.count === 0) return false;
    await tx.note.updateMany({ where: note, data: { updatedAt: new Date() } });
    return true;
  });
}

/**
 * Renames a note or changes its description or icon, leaving its sections and
 * pages alone (Ask's "change notebook"). Fields left undefined stay as they are.
 */
export async function updateNoteDetails(
  userId: string,
  noteId: string,
  data: { title?: string; description?: string | null; iconName?: string | null; iconLibrary?: string | null },
) {
  const result = await prisma.note.updateMany({
    where: { id: noteId, userId, deletedAt: null },
    data,
  });
  return result.count > 0;
}

/** The secret in this note's public link, or null while it is private. */
export async function getShareToken(userId: string, noteId: string) {
  const note = await prisma.note.findFirst({ where: { id: noteId, userId, deletedAt: null }, select: { shareToken: true } });
  return note?.shareToken ?? null;
}

/**
 * Turns a note's public link on or off. Off forgets the secret, so the old link
 * never works again and turning it back on makes a new one. `null` when the note
 * isn't this user's.
 */
export async function setNoteShared(userId: string, noteId: string, shared: boolean): Promise<{ token: string | null } | null> {
  const note = await prisma.note.findFirst({ where: { id: noteId, userId, deletedAt: null }, select: { shareToken: true, updatedAt: true } });
  if (!note) return null;
  if (shared === Boolean(note.shareToken)) return { token: note.shareToken };
  const token = shared ? randomBytes(18).toString("base64url") : null;
  const saved = await prisma.note.updateMany({
    where: { id: noteId, userId, deletedAt: null },
    // Sharing isn't an edit, so the note keeps its place and its "edited" date.
    data: { shareToken: token, sharedAt: shared ? new Date() : null, updatedAt: note.updatedAt },
  });
  return saved.count > 0 ? { token } : null;
}

const isShareToken = (token: string) => /^[\w-]{24}$/.test(token);

/**
 * The note behind a public link. The only read here without a `userId`: holding
 * the link is the permission. Nothing about the owner is selected.
 */
export async function getSharedNote(token: string): Promise<NoteDetail | null> {
  if (!isShareToken(token)) return null;
  return prisma.note.findFirst({ where: { shareToken: token, deletedAt: null }, select: TREE_SELECT });
}

/** Move to trash, which also ends its public link. Nothing else leaves the database here. */
export async function trashNote(userId: string, noteId: string) {
  const result = await prisma.note.updateMany({
    where: { id: noteId, userId, deletedAt: null },
    data: { deletedAt: new Date(), shareToken: null, sharedAt: null },
  });
  return result.count > 0;
}

export async function restoreNote(userId: string, noteId: string) {
  const result = await prisma.note.updateMany({
    where: { id: noteId, userId, deletedAt: { not: null } },
    data: { deletedAt: null },
  });
  return result.count > 0;
}

export async function toggleFavorite(userId: string, noteId: string) {
  const note = await prisma.note.findFirst({
    where: { id: noteId, userId },
    select: { favorite: true },
  });
  if (!note) return null;

  await prisma.note.updateMany({
    where: { id: noteId, userId },
    data: { favorite: !note.favorite },
  });
  return !note.favorite;
}
