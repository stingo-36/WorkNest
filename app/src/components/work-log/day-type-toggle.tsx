"use client";

import { DAY_LABEL, type DayType } from "@/components/work-log/day-type";

const DAY_TYPES: DayType[] = ["Work", "Holiday", "Leave"];

/** Work day / Holiday / Leave as one segmented radio group. */
export function DayTypeToggle({ name, labelledBy, value, onChange, disabled }: {
  name: string;
  labelledBy: string;
  value: DayType;
  onChange: (next: DayType) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="lg-seg lg-day">
      {DAY_TYPES.map((option) => (
        <label key={option}>
          <input type="radio" name={name} value={option} checked={value === option} disabled={disabled} onChange={() => onChange(option)} className="sr-only" />
          {DAY_LABEL[option]}
        </label>
      ))}
    </div>
  );
}
