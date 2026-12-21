"use server";

import { revalidatePath } from "next/cache";

import { fail, notFound, ok, parseOrFail } from "@/lib/result";
import { requireUserId } from "@/lib/session";
import * as study from "@/lib/study";
import {
  addStudyChaptersSchema,
  createStudySubjectSchema,
  linkStudyChapterSchema,
  moveStudyChapterSchema,
  renameStudyChapterSchema,
  setStudyChapterFinishedSchema,
  studyChapterIdSchema,
  studyChapterLinkIdSchema,
  studySubjectIdSchema,
  updateStudySubjectSchema,
} from "@/lib/validation";

/** /study and /study/[subjectId]. Every change shows on both. */
function refresh(subjectId: string) {
  revalidatePath("/study");
  revalidatePath(`/study/${subjectId}`);
}

export async function createStudySubject(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(createStudySubjectSchema, input);
  if (!parsed.ok) return parsed;

  const subject = await study.createStudySubject(userId, parsed.data);
  revalidatePath("/study");
  return ok(subject);
}

export async function updateStudySubject(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(updateStudySubjectSchema, input);
  if (!parsed.ok) return parsed;

  const { subjectId, ...data } = parsed.data;
  if (!(await study.updateStudySubject(userId, subjectId, data))) return notFound("Subject not found");
  refresh(subjectId);
  return ok({ saved: true });
}

export async function deleteStudySubject(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(studySubjectIdSchema, input);
  if (!parsed.ok) return parsed;

  if (!(await study.deleteStudySubject(userId, parsed.data.subjectId))) return notFound("Subject not found");
  revalidatePath("/study");
  return ok({ removed: true });
}

export async function addStudyChapters(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(addStudyChaptersSchema, input);
  if (!parsed.ok) return parsed;

  const { subjectId, chapters } = parsed.data;
  if (!(await study.addStudyChapters(userId, subjectId, chapters))) return notFound("Subject not found");
  refresh(subjectId);
  return ok({ added: chapters.length });
}

export async function renameStudyChapter(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(renameStudyChapterSchema, input);
  if (!parsed.ok) return parsed;

  const subjectId = await study.renameStudyChapter(userId, parsed.data.chapterId, parsed.data.title);
  if (!subjectId) return notFound("Chapter not found");
  refresh(subjectId);
  return ok({ saved: true });
}

export async function deleteStudyChapter(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(studyChapterIdSchema, input);
  if (!parsed.ok) return parsed;

  const subjectId = await study.deleteStudyChapter(userId, parsed.data.chapterId);
  if (!subjectId) return notFound("Chapter not found");
  refresh(subjectId);
  return ok({ removed: true });
}

export async function moveStudyChapter(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(moveStudyChapterSchema, input);
  if (!parsed.ok) return parsed;

  const subjectId = await study.moveStudyChapter(userId, parsed.data.chapterId, parsed.data.direction);
  if (!subjectId) return notFound("Chapter not found");
  refresh(subjectId);
  return ok({ moved: true });
}

export async function setStudyChapterFinished(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(setStudyChapterFinishedSchema, input);
  if (!parsed.ok) return parsed;

  const subjectId = await study.setStudyChapterFinished(userId, parsed.data.chapterId, parsed.data.finished);
  if (!subjectId) return notFound("Chapter not found");
  refresh(subjectId);
  return ok({ finished: parsed.data.finished });
}

export async function linkStudyChapter(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(linkStudyChapterSchema, input);
  if (!parsed.ok) return parsed;

  const { chapterId, kind, targetId } = parsed.data;
  const subjectId = await study.linkStudyChapter(userId, chapterId, kind, targetId);
  if (!subjectId) return notFound("Chapter not found");
  if (subjectId === "missing") {
    return fail("VALIDATION_ERROR", kind === "page" ? "That page isn't in your notebooks" : "That resource isn't in your library", { targetId: "Pick one of yours" });
  }
  refresh(subjectId);
  return ok({ linked: true });
}

export async function unlinkStudyChapter(input: unknown) {
  const userId = await requireUserId();
  const parsed = parseOrFail(studyChapterLinkIdSchema, input);
  if (!parsed.ok) return parsed;

  const subjectId = await study.unlinkStudyChapter(userId, parsed.data.linkId);
  if (!subjectId) return notFound("Link not found");
  refresh(subjectId);
  return ok({ removed: true });
}
