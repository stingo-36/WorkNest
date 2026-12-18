"use client";

import { GraduationCap, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { studyColorHex } from "@/lib/study-colors";

import { NewSubjectDialog } from "./subject-dialogs";
import { STATE_LABEL, chapterStates, checkpointText, plural, type SubjectSummary } from "./types";

/** /study: one card per subject, its chapters as a strip that ends at the checkpoint. */
export function StudyOverview({ subjects }: { subjects: SubjectSummary[] }) {
  const [creating, setCreating] = useState(false);

  return (
    <div className="tk-focus st">
      <header className="st-head">
        <div>
          <p>Every subject as a path of chapters, ending at its exam or deadline.</p>
          <h1>Study timeline</h1>
        </div>
        {subjects.length ? (
          <button type="button" className="st-new" onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" />
            Add subject
          </button>
        ) : null}
      </header>

      {subjects.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No subjects yet"
          description="Add a subject, list its chapters, and tick them off on the way to the exam. Link each chapter to your notes and resources."
          action={
            <button type="button" className="st-new" onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              Add a subject
            </button>
          }
        />
      ) : (
        <ul className="st-grid" aria-label="Your subjects">
          {subjects.map((subject) => (
            <SubjectCard key={subject.id} subject={subject} />
          ))}
        </ul>
      )}

      <NewSubjectDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function SubjectCard({ subject }: { subject: SubjectSummary }) {
  const states = chapterStates(subject.chapters);
  const done = states.filter((s) => s === "done").length;
  const current = states.indexOf("now");
  const checkpoint = checkpointText(subject);
  const total = subject.chapters.length;

  return (
    <li className="st-card" style={{ "--st": studyColorHex(subject.color) } as React.CSSProperties}>
      <div className="st-band">
        <div className="min-w-0">
          <h2><Link href={`/study/${subject.id}`}>{subject.name}</Link></h2>
          <p>{total ? `${done} of ${plural(total, "chapter")} finished` : "No chapters yet"}</p>
        </div>
        {checkpoint ? <span className="st-pill">{checkpoint}</span> : null}
      </div>

      <div className="st-card-body">
        {total ? (
          <ol className="st-strip" aria-label="Chapters">
            {subject.chapters.map((chapter, i) => (
              <li key={chapter.id} className={`is-${states[i]}`} title={chapter.title}>
                <span className="sr-only">{`${chapter.title}: ${STATE_LABEL[states[i]]}`}</span>
              </li>
            ))}
            {checkpoint ? <li className="st-strip-end" aria-label={checkpoint} /> : null}
          </ol>
        ) : null}

        <dl className="st-now">
          <div className="is-now">
            <dt>Now</dt>
            <dd>{current >= 0 ? subject.chapters[current].title : total ? "Every chapter finished" : "Add your chapters"}</dd>
          </div>
          <div>
            <dt>Next</dt>
            <dd>{current >= 0 && current + 1 < total ? subject.chapters[current + 1].title : checkpoint ?? "—"}</dd>
          </div>
        </dl>

        <p className="st-card-foot">
          <span>{plural(subject.pageCount, "note page")}</span>
          <span>{plural(subject.resourceCount, "resource")}</span>
        </p>
      </div>
    </li>
  );
}
