import { Check } from "lucide-react";

/**
 * Numbered step header for the day page (2026-11-18 redesign): a number that
 * turns into a tick when the step is done, the title, and a one-line prompt.
 */
export function StepHeading({
  id,
  step,
  done = false,
  title,
  hint,
}: {
  id: string;
  step: number;
  done?: boolean;
  title: string;
  hint?: string;
}) {
  return (
    <div className="lg-step-head">
      <h2 id={id}>
        <span data-done={done || undefined} aria-hidden="true">{done ? <Check strokeWidth={3} /> : step}</span>
        {title}
        {done ? <span className="sr-only">, written</span> : null}
      </h2>
      {hint ? <p>{hint}</p> : null}
    </div>
  );
}
