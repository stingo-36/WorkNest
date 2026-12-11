"use client";

import { Link2, Paperclip } from "lucide-react";
import { useId, useRef, useState } from "react";

/**
 * The buttons under the writing box. T- and M- say what a line is when its name
 * alone can't; the rest of the row is the user's recent tickets and default
 * meetings. Below them, attach a file or add a link.
 */
export function LineStarts({
  shortcuts,
  ticketsEnabled,
  disabled,
  uploading,
  onStart,
  onLink,
  onFiles,
}: {
  shortcuts: Array<{ insert: string; label: string; hint: string | null }>;
  ticketsEnabled: boolean;
  disabled: boolean;
  uploading: boolean;
  /** Start a line with this text, or carry on the one the day already has for it. */
  onStart: (value: string) => void;
  onLink: (url: string) => void;
  onFiles: (files: File[]) => void;
}) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const linkRef = useRef<HTMLButtonElement>(null);
  const [linking, setLinking] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

  function toggle(next: boolean) {
    setLinking(next);
    setValue("");
    setError("");
  }

  function add() {
    const typed = value.trim();
    if (!typed) return;
    const url = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`;
    // "https://notes" parses too, so ask for a dot in what was typed without http.
    if (/\s/.test(typed) || !URL.canParse(url) || (url !== typed && !typed.includes("."))) {
      setError("That doesn’t look like a link. Paste the whole address.");
      return;
    }
    toggle(false);
    onLink(url);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Start a line with">
        {ticketsEnabled ? (
          <button type="button" className="dw-chip" data-tone="prefix" disabled={disabled} onClick={() => onStart("T-")}>
            <b>T-</b> Ticket
          </button>
        ) : null}
        <button type="button" className="dw-chip" data-tone="prefix" disabled={disabled} onClick={() => onStart("M-")}>
          <b>M-</b> Meeting
        </button>
        {shortcuts.map((item) => (
          <button
            key={item.insert}
            type="button"
            className="dw-chip"
            title={item.hint ?? undefined}
            aria-label={`Start a line with ${item.label}${item.hint ? `, ${item.hint}` : ""}`}
            disabled={disabled}
            onClick={() => onStart(item.insert)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Attach">
        <button type="button" className="dw-chip" data-tone="outline" disabled={disabled || uploading} onClick={() => fileRef.current?.click()}>
          <Paperclip className="size-4" aria-hidden="true" /> {uploading ? "Uploading…" : "Attach PDF or file"}
        </button>
        <button ref={linkRef} type="button" className="dw-chip" data-tone="outline" aria-expanded={linking} disabled={disabled} onClick={() => toggle(!linking)}>
          <Link2 className="size-4" aria-hidden="true" /> Add link
        </button>
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          aria-label="Files to attach"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = ""; // So the same file can be picked again.
            if (files.length) onFiles(files);
          }}
        />
      </div>

      {linking ? (
        <div
          className="dw-ask"
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            toggle(false);
            linkRef.current?.focus();
          }}
        >
          <label htmlFor={`${id}-link`} className="text-sm font-medium text-text">Link</label>
          <div className="flex gap-2">
            <input
              id={`${id}-link`}
              autoFocus
              autoComplete="off"
              inputMode="url"
              value={value}
              maxLength={2000}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              onChange={(event) => {
                setValue(event.target.value);
                setError("");
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                event.preventDefault();
                add();
              }}
            />
            <button type="button" className="dw-btn" disabled={!value.trim()} onClick={add}>Add</button>
          </div>
          {error ? <p id={`${id}-error`} role="alert" className="text-sm text-danger">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
