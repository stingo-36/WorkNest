"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { createStudySubject, updateStudySubject } from "@/actions/study";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { STUDY_COLORS, type StudyColorKey } from "@/lib/study-colors";

import type { SubjectFields } from "./types";

type Values = { name: string; color: StudyColorKey; checkpointLabel: string; checkpointDate: string };

/** Name, colour and checkpoint: shared by "Add a subject" and "Subject details". */
function SubjectFieldset({ idPrefix, values, set, errors }: { idPrefix: string; values: Values; set: (patch: Partial<Values>) => void; errors: Record<string, string> }) {
  return (
    <>
      <Field label="Subject" htmlFor={`${idPrefix}-name`} error={errors.name} required>
        <Input id={`${idPrefix}-name`} value={values.name} onChange={(e) => set({ name: e.target.value })} placeholder="Linear Algebra" maxLength={120} autoFocus />
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-text">Colour</legend>
        <div className="st-swatches">
          {STUDY_COLORS.map((c) => {
            const on = values.color === c.key;
            return (
              <label key={c.key} className="st-swatch" style={{ "--st": c.hex } as React.CSSProperties}>
                <input type="radio" name={`${idPrefix}-color`} value={c.key} checked={on} onChange={() => set({ color: c.key })} className="sr-only" />
                <span aria-hidden="true">{on ? <Check /> : null}</span>
                <span className="sr-only">{c.label}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="st-two">
        <Field label="Ends at" htmlFor={`${idPrefix}-label`} hint="An exam or deadline. Optional." error={errors.checkpointLabel}>
          <Input id={`${idPrefix}-label`} value={values.checkpointLabel} onChange={(e) => set({ checkpointLabel: e.target.value })} placeholder="Final exam" maxLength={60} />
        </Field>
        <Field label="On" htmlFor={`${idPrefix}-date`} error={errors.checkpointDate}>
          <Input id={`${idPrefix}-date`} type="date" value={values.checkpointDate} onChange={(e) => set({ checkpointDate: e.target.value })} />
        </Field>
      </div>
    </>
  );
}

const blank: Values = { name: "", color: "blue", checkpointLabel: "", checkpointDate: "" };

/** "Add a subject": its details and, optionally, its chapters one per line. Opens the new subject. */
export function NewSubjectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(blank);
  const [chapters, setChapters] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    start(async () => {
      const result = await createStudySubject({ ...values, checkpointDate: values.checkpointDate || null, chapters });
      if (!result.ok) {
        setErrors(result.error.fields ?? { _form: result.error.message });
        return;
      }
      router.push(`/study/${result.data.id}`);
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a subject"
      size="lg"
      sheetOnPhone
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="st-new" loading={pending}>Add subject</Button>
        </>
      }
    >
      <form id="st-new" onSubmit={submit} className="flex flex-col gap-5">
        <SubjectFieldset idPrefix="st-new" values={values} set={(patch) => setValues((v) => ({ ...v, ...patch }))} errors={errors} />
        <Field label="Chapters" htmlFor="st-new-chapters" hint="One per line, in the order you'll study them. You can add more later." error={errors.chapters}>
          <Textarea id="st-new-chapters" value={chapters} onChange={(e) => setChapters(e.target.value)} rows={6} placeholder={"Vectors\nMatrices\nDeterminants"} />
        </Field>
        <FormError>{errors._form}</FormError>
      </form>
    </Modal>
  );
}

/** Rename a subject, change its colour or its checkpoint. */
export function SubjectDetailsDialog({ subject, onClose }: { subject: SubjectFields | null; onClose: () => void }) {
  return subject ? <DetailsForm key={subject.id} subject={subject} onClose={onClose} /> : null;
}

function DetailsForm({ subject, onClose }: { subject: SubjectFields; onClose: () => void }) {
  const router = useRouter();
  const [values, setValues] = useState<Values>({
    name: subject.name,
    color: (STUDY_COLORS.find((c) => c.key === subject.color)?.key ?? "blue") as StudyColorKey,
    checkpointLabel: subject.checkpointLabel ?? "",
    checkpointDate: subject.checkpointDate ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    start(async () => {
      const result = await updateStudySubject({ subjectId: subject.id, ...values, checkpointDate: values.checkpointDate || null });
      if (!result.ok) {
        setErrors(result.error.fields ?? { _form: result.error.message });
        return;
      }
      toast.success("Subject saved");
      router.refresh();
      onClose();
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Subject details"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="st-details" loading={pending}>Save</Button>
        </>
      }
    >
      <form id="st-details" onSubmit={submit} className="flex flex-col gap-5">
        <SubjectFieldset idPrefix="st-details" values={values} set={(patch) => setValues((v) => ({ ...v, ...patch }))} errors={errors} />
        <FormError>{errors._form}</FormError>
      </form>
    </Modal>
  );
}
