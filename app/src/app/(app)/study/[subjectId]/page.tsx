import "../study.css";

import { notFound } from "next/navigation";

import { SubjectPath } from "@/components/study/subject-path";
import type { ChapterLink } from "@/components/study/types";
import { requireUserId } from "@/lib/session";
import { getStudySubject, listNotePageChoices, listResourceChoices } from "@/lib/study";

export const metadata = { title: "Study timeline" };

const dayKey = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

export default async function StudySubjectPage({ params }: { params: Promise<{ subjectId: string }> }) {
  const { subjectId } = await params;
  const userId = await requireUserId();
  const [subject, pages, resources] = await Promise.all([
    getStudySubject(userId, subjectId),
    listNotePageChoices(userId),
    listResourceChoices(userId),
  ]);
  if (!subject) notFound();

  const chapters = subject.chapters.map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    finished: chapter.finishedAt !== null,
    links: chapter.links.flatMap((link): ChapterLink[] => {
      if (link.notePage) {
        const { note, title: section } = link.notePage.section;
        return [{ id: link.id, targetId: link.notePage.id, kind: "page", title: link.notePage.title, where: `${note.title} › ${section}`, href: `/notes/${note.id}#page-${link.notePage.id}` }];
      }
      if (link.resource) {
        const { url } = link.resource;
        return [{ id: link.id, targetId: link.resource.id, kind: "resource", title: link.resource.title, where: link.resource.type, href: url ?? "/resources", external: Boolean(url) }];
      }
      return [];
    }),
  }));

  return (
    <SubjectPath
      subject={{ ...subject, checkpointDate: dayKey(subject.checkpointDate), chapters }}
      pages={pages.map((p) => ({ id: p.id, title: p.title, where: `${p.section.note.title} › ${p.section.title}` }))}
      resources={resources.map((r) => ({ id: r.id, title: r.title, where: r.type }))}
    />
  );
}
