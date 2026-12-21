import "./study.css";

import { StudyOverview } from "@/components/study/study-overview";
import { requireUserId } from "@/lib/session";
import { listStudySubjects } from "@/lib/study";

export const metadata = { title: "Study timeline" };

/** A calendar day as "YYYY-MM-DD" (stored at UTC midnight). */
const dayKey = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

export default async function StudyPage() {
  const userId = await requireUserId();
  const subjects = await listStudySubjects(userId);

  return <StudyOverview subjects={subjects.map((s) => ({ ...s, checkpointDate: dayKey(s.checkpointDate) }))} />;
}
