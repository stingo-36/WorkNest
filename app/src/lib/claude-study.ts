import "server-only";

import { pick, titles } from "@/lib/claude-artifacts";
import { prisma } from "@/lib/prisma";
import { type ActionResult, fail, ok } from "@/lib/result";
import type { ClaudeStudySubject } from "@/lib/validation";

/**
 * Making a Study timeline subject for Claude (MCP `create_study_subject`, 2026-12-21):
 * a subject, its chapters and each chapter's note pages in one go. Every notebook,
 * section and page is looked up first, owner-scoped, and a name that can't be found
 * fails the whole call naming what does exist, so nothing half-made is left behind.
 */

type NotebookTree = { id: string; title: string; sections: Array<{ id: string; title: string; pages: Array<{ id: string; title: string }> }> };

async function notebookTree(userId: string, noteId: string): Promise<NotebookTree | null> {
  return prisma.note.findFirst({
    where: { id: noteId, userId, deletedAt: null },
    select: {
      id: true,
      title: true,
      sections: { orderBy: { order: "asc" }, select: { id: true, title: true, pages: { orderBy: { order: "asc" }, select: { id: true, title: true } } } },
    },
  });
}

/** Which page ids each chapter links to, in chapter order, or why one can't be found. */
async function resolvePages(userId: string, chapters: ClaudeStudySubject["chapters"]): Promise<ActionResult<string[][]>> {
  const outline = await prisma.note.findMany({ where: { userId, deletedAt: null }, select: { id: true, title: true } });
  const trees = new Map<string, NotebookTree | null>();
  const resolved: string[][] = [];

  for (const chapter of chapters) {
    const where = `chapter "${chapter.title}"`;
    if (!chapter.notebook) {
      if (chapter.section || chapter.pages?.length) return fail("VALIDATION_ERROR", `Give the notebook for ${where}'s section or pages.`);
      resolved.push([]);
      continue;
    }
    if (!chapter.section && !chapter.pages?.length) return fail("VALIDATION_ERROR", `For ${where}, name a section (to link all its pages) or the pages to link.`);

    const notebook = pick(outline, chapter.notebook, "notebook");
    if (!notebook.ok) return notebook;
    if (!notebook.data) return fail("NOT_FOUND", `There is no notebook called "${chapter.notebook}" (${where}). The notebooks are: ${titles(outline) || "none"}.`);
    if (!trees.has(notebook.data.id)) trees.set(notebook.data.id, await notebookTree(userId, notebook.data.id));
    const tree = trees.get(notebook.data.id);
    if (!tree) return fail("NOT_FOUND", `"${notebook.data.title}" was just removed.`);

    let pool = tree.sections.flatMap((s) => s.pages);
    if (chapter.section) {
      const section = pick(tree.sections, chapter.section, "section");
      if (!section.ok) return section;
      if (!section.data) return fail("NOT_FOUND", `"${tree.title}" has no section called "${chapter.section}" (${where}). Its sections are: ${titles(tree.sections) || "none"}.`);
      pool = section.data.pages;
    }

    if (!chapter.pages?.length) {
      resolved.push(pool.map((p) => p.id));
      continue;
    }
    const ids: string[] = [];
    for (const wanted of chapter.pages) {
      const page = pick(pool, wanted, "page");
      if (!page.ok) return page;
      if (!page.data) return fail("NOT_FOUND", `There is no page called "${wanted}" for ${where}. The pages there are: ${titles(pool) || "none"}.`);
      if (!ids.includes(page.data.id)) ids.push(page.data.id);
    }
    resolved.push(ids);
  }
  return ok(resolved);
}

export async function createStudySubjectForClaude(userId: string, input: ClaudeStudySubject): Promise<ActionResult<{ id: string; chapters: number; links: number }>> {
  const pages = await resolvePages(userId, input.chapters);
  if (!pages.ok) return pages;

  const last = await prisma.studySubject.aggregate({ where: { userId }, _max: { order: true } });
  const subject = await prisma.studySubject.create({
    data: {
      userId,
      name: input.name,
      color: input.color ?? "blue",
      checkpointLabel: input.checkpoint_label ?? null,
      checkpointDate: input.checkpoint_date ?? null,
      order: (last._max.order ?? -1) + 1,
      chapters: {
        create: input.chapters.map((chapter, order) => ({
          userId,
          title: chapter.title,
          order,
          links: { create: pages.data[order].map((notePageId) => ({ userId, notePageId })) },
        })),
      },
    },
    select: { id: true },
  });
  return ok({ id: subject.id, chapters: input.chapters.length, links: pages.data.reduce((n, ids) => n + ids.length, 0) });
}
