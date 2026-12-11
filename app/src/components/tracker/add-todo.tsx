"use client";

import { useState } from "react";
import { ChecklistEditor } from "@/components/tracker/checklist-editor";
import { AddPill, DatePanel, DateTool, StarTool, useCreate } from "@/components/tracker/kit";
import { PERSONAL_MAX } from "@/lib/checklist";

/** "Good morning" / "Good afternoon" / "Good evening" by the browser's clock. */
export function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** Personal sticky notes start without a date — they're jotted, not scheduled. */
export function AddTodo({ today, personal = false, onAdded }: { today: string; personal?: boolean; onAdded?: (id: string) => void }) {
  const startDate = personal ? "" : today;
  const [subject, setSubject] = useState("");
  // Personal: a short title, then a checklist (2026-12-11). Stored as one subject: title, newline, list.
  const [details, setDetails] = useState("");
  const [round, setRound] = useState(0); // a new editor after each save
  const [date, setDate] = useState(startDate);
  const [pinned, setPinned] = useState(false);
  const [panel, setPanel] = useState(false);
  // The details box appears once you start, so an idle bar is one line. It stays
  // open after that: closing on blur would move the list under the pointer.
  const [started, setStarted] = useState(false);
  const { create, pending, error, setError } = useCreate((id) => { setSubject(""); setDetails(""); setRound((n) => n + 1); setDate(startDate); setPinned(false); setPanel(false); onAdded?.(id); });

  function save() {
    if (pending) return;
    // The button is always live (a greyed CTA reads as broken); empty → point at the field.
    if (!subject.trim()) { setError(personal ? "Add a title first" : "Write the to-do first"); document.getElementById("add-todo")?.focus(); return; }
    const text = personal ? [subject.trim(), details.trim()].filter(Boolean).join("\n") : subject.trim();
    if (personal && text.length > PERSONAL_MAX) { setError(`This is ${text.length - PERSONAL_MAX} characters too long`); return; }
    create({ kind: "Task", subject: personal ? text : text.slice(0, 300), dueDate: date || null, personal }, pinned);
  }

  return (
    <div
      onFocus={() => setStarted(true)}
      // Personal: Enter in the title goes to the list; only Add saves.
      onKeyDownCapture={(event) => {
        if (!personal || event.key !== "Enter" || event.nativeEvent.isComposing || (event.target as HTMLElement).id !== "add-todo") return;
        event.preventDefault();
        document.getElementById("add-todo-details")?.focus();
      }}
    >
    <AddPill
      label={personal ? "Add a personal to-do" : "Add a to-do"}
      inputId="add-todo"
      placeholder={personal ? "Add a personal to-do" : "Add a to-do"}
      value={subject}
      onChange={(value) => { setSubject(value); setError(undefined); }}
      onSubmit={save}
      pending={pending}
      error={error}
      tools={
        <>
          <DateTool label="Set due date" value={date} today={today} expanded={panel} onClick={() => setPanel(!panel)} />
          <StarTool value={pinned} onChange={setPinned} />
        </>
      }
      panel={panel ? <DatePanel id="add-todo-date" label="Due date" value={date} onChange={setDate} onClose={() => setPanel(false)} /> : null}
      below={personal && started ? (
        <div className="border-t border-border px-4 py-2.5 md:pl-12">
          <ChecklistEditor key={round} id="add-todo-details" label="List (optional)" initial="" placeholder="Write a line, then press Enter to make it a checkbox" onChange={(body) => { setDetails(body); setError(undefined); }} onSubmit={save} />
        </div>
      ) : null}
    />
    </div>
  );
}
