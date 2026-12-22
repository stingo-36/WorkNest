"use client";

import { GitPullRequestClosed, type LucideIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { createContribution, updateContribution } from "@/actions/contributions";
import { STEP_ICON } from "@/components/contributions/step-icon";
import type { ContributionDetail } from "@/components/contributions/types";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import { CONTRIBUTION_STEPS, isIssueOnly, type ContributionStep } from "@/lib/contribution-steps";

const NO_STEPS = { fixed: true, pushed: false, opened: false, commented: false, replied: false, merged: false };

/**
 * The one place a contribution changes: Add when `saved` is missing, else Edit.
 * Nothing is kept until Save. "Fixed locally" starts on for a new one: that's
 * usually why you're here.
 */
export function ContributionForm({ saved, onClose }: { saved?: ContributionDetail; onClose: () => void }) {
  const [values, setValues] = useState({
    module: saved?.module ?? "",
    title: saved?.title ?? "",
    issue: saved?.issueUrl ?? "",
    mergeRequest: saved?.mergeRequest ? String(saved.mergeRequest) : "",
    problem: saved?.problem ?? "",
    commentDraft: saved?.commentDraft ?? "",
    commitMessage: saved?.commitMessage ?? "",
    notes: saved?.notes ?? "",
    folder: saved?.folder ?? "",
    branch: saved?.branch ?? "",
  });
  // What it looked like on opening: the Mac check may refresh `saved` meanwhile.
  const [before] = useState(saved?.steps ?? NO_STEPS);
  const [steps, setSteps] = useState(before);
  const [closed, setClosed] = useState(saved?.closed ?? false);
  const [error, setError] = useState<{ message: string; fields?: Record<string, string> } | null>(null);
  const [pending, startTransition] = useTransition();

  const issueOnly = !!saved && isIssueOnly(saved);

  function set(name: keyof typeof values, value: string) {
    // A merge request number means it's open.
    if (name === "mergeRequest" && value && !values.mergeRequest) setSteps((current) => ({ ...current, opened: true }));
    setValues((current) => ({ ...current, [name]: value }));
  }

  function toggle(step: ContributionStep) {
    setSteps((current) => ({ ...current, [step]: !current[step] }));
    if (step === "merged" && !steps.merged) setClosed(false);
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const keys = CONTRIBUTION_STEPS.map(({ key }) => key);
      const result = saved
        ? await updateContribution({ ...values, contributionId: saved.id, closed, steps: Object.fromEntries(keys.filter((key) => steps[key] !== before[key]).map((key) => [key, steps[key]])) })
        : await createContribution({ ...values, steps: keys.filter((key) => steps[key]) });
      if (result.ok) { onClose(); return; }
      setError(result.error);
      // The form is long: go to the field that needs fixing.
      const first = Object.keys(result.error.fields ?? {})[0];
      if (first) document.getElementById(`contribution-${first}`)?.focus();
    });
  }

  const field = (name: keyof typeof values, label: string, { placeholder, required, rows }: { placeholder?: string; required?: boolean; rows?: number } = {}) => {
    const id = `contribution-${name}`;
    const message = error?.fields?.[name];
    const props = {
      id,
      value: values[name],
      placeholder,
      onChange: (event: { target: { value: string } }) => set(name, event.target.value),
      "aria-invalid": !!message,
      "aria-describedby": message ? `${id}-error` : undefined,
    };
    return (
      <Field label={label} htmlFor={id} error={message} required={required}>
        {rows ? <Textarea {...props} rows={rows} /> : <Input {...props} autoComplete="off" />}
      </Field>
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={saved ? "Edit contribution" : "Add contribution"}
      size="lg"
      sheetOnPhone
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button type="submit" form="contribution-form" loading={pending}>Save</Button>
        </>
      }
    >
      <form id="contribution-form" onSubmit={save} noValidate className="flex flex-col gap-5">
        {error && !error.fields ? <FormError>{error.message}</FormError> : null}
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-text">Done so far</legend>
          <div className="flex flex-wrap gap-2">
            {CONTRIBUTION_STEPS.map(({ key, label }) => <Choice key={key} step={key} icon={STEP_ICON[key]} label={label} on={steps[key]} onClick={() => toggle(key)} />)}
            {saved && !steps.merged ? <Choice icon={GitPullRequestClosed} label={issueOnly ? "Issue closed" : "Closed without merging"} on={closed} onClick={() => setClosed((current) => !current)} /> : null}
          </div>
        </fieldset>
        {field("title", issueOnly ? "Title" : "What you fixed", { placeholder: "Select arrow stays on the right in Arabic forms", required: true })}
        <div className="grid gap-5 md:grid-cols-2">
          {field("module", "Module", { placeholder: "Tagify", required: true })}
          {field("mergeRequest", "Merge request number (optional)", { placeholder: "287" })}
        </div>
        {field("issue", "Issue link or number (optional)", { placeholder: "https://www.drupal.org/project/…" })}
        {saved ? (
          <>
            {saved.writeUp ? (
              <p className="text-sm text-text-muted">The write-up comes from docs/issues.md on your Mac. Change it there and the next check brings it over.</p>
            ) : (
              <>
                {field("problem", issueOnly ? "The issue" : "Problem and fix", { rows: 3, placeholder: "What was wrong, and how you fixed it" })}
                {field("commentDraft", "Issue comment", { rows: 5, placeholder: "Draft the comment you'll post on the issue" })}
              </>
            )}
            {field("commitMessage", "Commit message", { rows: 2, placeholder: "Issue #1234567: What changed" })}
            {field("notes", "Your notes", { rows: 3, placeholder: "Anything to remember" })}
            {saved.fromMac ? null : (
              <div className="grid gap-5 md:grid-cols-2">
                {field("folder", "Folder on your Mac")}
                {field("branch", "Branch")}
              </div>
            )}
          </>
        ) : null}
      </form>
    </Modal>
  );
}

function Choice({ step, icon: Icon, label, on, onClick }: { step?: ContributionStep; icon: LucideIcon; label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="ct-choice" data-step={step}>
      <Icon aria-hidden="true" />
      {label}
    </button>
  );
}
