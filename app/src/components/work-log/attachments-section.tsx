"use client";

import { ExternalLink, FileText, Link2, Loader2, Trash2, UploadCloud } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";

import { addWorkLogLink, deleteWorkLogAttachment } from "@/actions/worklog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { attachmentHref, formatBytes } from "@/components/work-log/attachment-utils";
import type { EditorAttachment } from "@/components/work-log/types";

const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Files & links: upload (drop, browse, or paste a screenshot anywhere on the
 * page outside a text box) and add links. A paste inside a text box still goes
 * into that box — the Markdown editor uploads it inline.
 */
export function AttachmentsSection({ workLogId, initial, onCountChange }: { workLogId: string; initial: EditorAttachment[]; onCountChange?: (count: number) => void }) {
  const [items, setItems] = useState(initial);
  useEffect(() => onCountChange?.(items.length), [items.length, onCountChange]);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const [linkError, setLinkError] = useState("");
  const [addingLink, startAddLink] = useTransition();
  const [removingId, setRemovingId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<(list: File[]) => void>(() => {});
  useEffect(() => { uploadRef.current = (list) => void upload(list); });

  // Page-level paste: only when focus isn't in something editable.
  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      const files = Array.from(event.clipboardData?.files ?? []);
      if (!files.length) return;
      event.preventDefault();
      uploadRef.current(files);
    }
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  async function upload(list: FileList | File[]) {
    const files = Array.from(list);
    if (files.length === 0) return;
    const tooBig = files.find((file) => file.size > MAX_BYTES);
    if (tooBig) { toast.error(`“${tooBig.name}” is larger than 10 MB`); return; }
    const form = new FormData();
    files.forEach((file) => form.append("files", file));
    setUploading(true);
    try {
      const response = await fetch(`/api/work-logs/${workLogId}/attachments`, { method: "POST", body: form });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { toast.error(body.error ?? "Upload failed"); return; }
      const created = (body.attachments as EditorAttachment[]).map((item) => ({ ...item, createdAt: new Date(item.createdAt) }));
      setItems((current) => [...current, ...created]);
      toast.success(created.length === 1 ? "File uploaded" : `${created.length} files uploaded`);
    } catch {
      toast.error("Upload failed — check your connection");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function addLink() {
    setLinkError("");
    startAddLink(async () => {
      const result = await addWorkLogLink({ workLogId, url: url.trim(), label: label.trim() || undefined });
      if (!result.ok) { setLinkError(result.error.message); return; }
      setItems((current) => [...current, { ...result.data, createdAt: new Date(result.data.createdAt) }]);
      setUrl("");
      setLabel("");
      toast.success("Link added");
    });
  }

  async function remove(item: EditorAttachment) {
    setRemovingId(item.id);
    const result = await deleteWorkLogAttachment({ attachmentId: item.id });
    setRemovingId(null);
    if (!result.ok) { toast.error(result.error.message); return; }
    setItems((current) => current.filter((entry) => entry.id !== item.id));
    toast.success(item.kind === "Link" ? "Link removed" : "File removed");
  }

  return (
    <section aria-labelledby="attachments-heading" className="lg-panel lg-attach">
      <div className="lg-head">
        <h2 id="attachments-heading">Files and links</h2>
        {items.length ? <p>{items.length}</p> : null}
      </div>

      {/* The whole drop zone is the browse button too. */}
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); void upload(event.dataTransfer.files); }}
        className="lg-drop"
        data-over={dragging || undefined}
      >
        {uploading ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <UploadCloud className="size-5" aria-hidden="true" />}
        <b>{uploading ? "Uploading…" : "Drop files or browse"}</b>
        <small>Up to 10 MB each. A screenshot pasted on the page lands here too.</small>
      </button>
      <input ref={fileRef} type="file" multiple className="sr-only" id="attachment-files" tabIndex={-1} aria-hidden="true" onChange={(event) => event.target.files && void upload(event.target.files)} />

      <label htmlFor="attachment-url" className="sr-only">Link URL</label>
      <Input id="attachment-url" type="url" inputMode="url" value={url} placeholder="Paste a link" aria-invalid={linkError ? true : undefined} onChange={(event) => { setUrl(event.target.value); setLinkError(""); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addLink(); } }} />
      <div className="flex items-center gap-2">
        <label htmlFor="attachment-label" className="sr-only">Link label (optional)</label>
        <Input id="attachment-label" value={label} maxLength={160} placeholder="Label (optional)" className="min-w-0 flex-1" onChange={(event) => setLabel(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addLink(); } }} />
        <Button className="shrink-0" loading={addingLink} disabled={!url.trim()} onClick={addLink}>Add</Button>
      </div>
      {linkError ? <p className="text-xs font-medium text-danger" role="alert">{linkError}</p> : null}

      {items.length > 0 ? (
        <ul className="lg-files">
          {items.map((item) => (
            <li key={item.id}>
              <a href={attachmentHref(item)} target="_blank" rel="noopener noreferrer" title={item.kind === "Link" ? item.url ?? undefined : undefined}>
                {item.kind === "Link" ? <Link2 aria-hidden="true" /> : <FileText aria-hidden="true" />}
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                {item.kind === "Link" ? <ExternalLink aria-hidden="true" /> : <small>{formatBytes(item.size)}</small>}
                <span className="sr-only">(opens in a new tab)</span>
              </a>
              <Button variant="ghost" size="sm" iconOnly aria-label={`Remove ${item.name}`} title={`Remove ${item.name}`} disabled={removingId === item.id} onClick={() => void remove(item)}>
                {removingId === item.id ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
