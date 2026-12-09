"use client";

import { FileCode2, Upload } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";

import { cn } from "@/components/cn";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { artifactTitle, formatBytes, looksLikeHtml, MAX_ARTIFACT_BYTES, needsClaude } from "@/lib/note-artifacts";

import type { ArtifactAttrs } from "./editor-extensions";

type Picked = { file: File; needsClaude: boolean };

/** Pick an HTML file exported from Claude, name it, and upload it. */
export function ArtifactDialog({
  replacing,
  onClose,
  onAdded,
}: {
  /** The artifact being swapped for a newer file; its title is kept. */
  replacing?: ArtifactAttrs;
  onClose: () => void;
  onAdded: (artifact: ArtifactAttrs) => void;
}) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [title, setTitle] = useState(replacing?.title ?? "");
  const [error, setError] = useState<{ file?: string; title?: string }>({});
  const [over, setOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const fileErrorId = useId();

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_ARTIFACT_BYTES) return setError({ file: `That file is ${formatBytes(file.size)}. The limit is 4 MB.` });
    const html = await file.text();
    if (!/\.html?$/i.test(file.name) || !looksLikeHtml(html)) return setError({ file: "That isn't an HTML file. In Claude, choose Export, then HTML." });
    setPicked({ file, needsClaude: needsClaude(html) });
    setError({});
    if (!replacing) setTitle(artifactTitle(html, file.name));
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    void pick(event.dataTransfer.files[0]);
  };

  const submit = async () => {
    if (saving) return;
    if (!picked) return setError({ file: "Choose an HTML file first." });
    if (!title.trim()) return setError({ title: "Give the artifact a title." });

    setSaving(true);
    const form = new FormData();
    form.append("file", picked.file);
    form.append("title", title.trim());
    try {
      const response = await fetch("/api/note-artifacts", { method: "POST", body: form });
      const body = (await response.json().catch(() => ({}))) as { artifact?: { id: string; title: string; size: number }; error?: string };
      if (!response.ok || !body.artifact) throw new Error(body.error);
      onAdded({ artifactId: body.artifact.id, title: body.artifact.title, size: body.artifact.size });
    } catch (cause) {
      setError({ file: (cause instanceof Error && !(cause instanceof TypeError) && cause.message) || "Couldn't upload the file. Try again." });
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={replacing ? "Replace file" : "Add artifact"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void submit()} loading={saving}>{replacing ? "Replace" : "Add to page"}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div>
          <input ref={fileInput} type="file" accept=".html,.htm,text/html" className="sr-only" tabIndex={-1} aria-label="HTML file" onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = ""; }} />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            onDragOver={(event) => { event.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
            aria-describedby={error.file ? fileErrorId : undefined}
            className={cn(
              "flex min-h-36 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              over ? "border-primary bg-primary-subtle" : "border-border-strong bg-card-tint hover:border-primary",
            )}
          >
            {picked ? <FileCode2 aria-hidden="true" className="size-6 text-primary" /> : <Upload aria-hidden="true" className="size-6 text-primary" />}
            <span className="mt-1 text-base font-semibold break-all text-text">{picked ? picked.file.name : "Drop the HTML file here, or choose a file"}</span>
            <span className="text-sm text-text-muted">{picked ? `${formatBytes(picked.file.size)} · Choose another file` : "In Claude: Export, then HTML"}</span>
          </button>
          {error.file ? <p id={fileErrorId} role="alert" className="mt-2 text-sm text-danger">{error.file}</p> : null}
          {picked?.needsClaude ? (
            <p role="status" className="mt-2 rounded-lg bg-warning-subtle px-3 py-2 text-sm text-warning">
              Parts of this artifact only work on claude.ai, such as asking Claude or saving shared data. Check it here before you delete the original.
            </p>
          ) : null}
        </div>

        <Field label="Title" htmlFor={titleId} error={error.title}>
          <Input
            id={titleId}
            value={title}
            maxLength={200}
            placeholder="Filled in from the file"
            onChange={(event) => { setTitle(event.target.value); if (error.title) setError({}); }}
            // This popup sits inside the note's form; Enter must not save the note.
            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void submit(); } }}
          />
        </Field>
      </div>
    </Modal>
  );
}
