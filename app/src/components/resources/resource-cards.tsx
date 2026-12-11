"use client";

import { ArrowUpRight, Check, Clipboard, Pencil, Star, Trash2 } from "lucide-react";
import Autocomplete from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { createResource, deleteResource, toggleResourceFavorite, updateResource } from "@/actions/content";
import { undoGmailImport } from "@/actions/gmail";
import { cn } from "@/components/cn";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Modal } from "@/components/ui/modal";
import { TagInput } from "@/components/ui/tag-input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { TypeIcon } from "@/components/resources/type-icon";
import { MarkdownContent, MarkdownEditor } from "@/components/work-log/markdown-editor";
import { guessResourceType, guessTitleFromUrl, isWebLink, resourceTypeKey, typeMeta } from "@/lib/resource-types";

/**
 * The pieces the Resources screens share (split out of resource-library.tsx on
 * 2026-11-17): the resource shape, a folder's rows and sheets (2026-12-10), and the
 * add/edit popup.
 */

export type ResourceItem = {
  id: string;
  title: string;
  description: string;
  /** Free text from the user's resource-type list (Profile). */
  type: string;
  url: string | null;
  content: string;
  tags: string[];
  favorite: boolean;
  /** "gmail" when Gmail import added it. */
  source: string | null;
  sourceEmailDate: string | null;
  createdAt: string;
  updatedAt: string;
};

/**
 * One accent for every type — the palette's teal — so the page reads as part of
 * the app (it used to give each type its own rainbow hex). Types are told
 * apart by icon and name; navy marks what's selected.
 */
const TYPE_ACCENT = "var(--c-primary)";

// Keyed by `resourceTypeKey`, so a custom "Commands" behaves like the built-in "Command".
export const URL_TYPES = new Set(["Website", "App", "Link", "Tool", "Documentation", "Learning", "Drupal"].map(resourceTypeKey));
/** Types whose `content` is the thing itself (copied, shown monospace). Everything else has one Description box. */
export const CODE_TYPES = new Set(["Command", "Snippet"].map(resourceTypeKey));

/** Add a resource (starting from a pasted link or command), or edit one when `resource` is given — in a popup. */
export function ResourceComposer({ initialType, initialSource = "", resource, knownTags, typeOptions, onClose, onSaved }: { initialType: string; /** A link pasted into the page's search box. */ initialSource?: string; resource?: ResourceItem; knownTags: string[]; typeOptions: string[]; onClose: () => void; onSaved: () => void }) {
  // `initialType` is already the canonical spelling when editing, so saving merges a stray one.
  const [type, setType] = useState<string>(() => guessResourceType(initialSource, typeOptions) ?? initialType);
  const [title, setTitle] = useState(resource?.title ?? guessTitleFromUrl(initialSource));
  // Non-code types used to have a second "Notes or details" box; its text is
  // folded into Description here so editing an old resource loses nothing.
  const [description, setDescription] = useState(() => {
    const base = resource?.description ?? "";
    if (!resource?.content || CODE_TYPES.has(resourceTypeKey(resource.type))) return base;
    return [base, resource.content].filter(Boolean).join("\n\n");
  });
  const [url, setUrl] = useState(resource?.url ?? "");
  const [content, setContent] = useState(resource && CODE_TYPES.has(resourceTypeKey(resource.type)) ? resource.content : "");
  const [tags, setTags] = useState<string[]>(resource?.tags ?? []);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const expectsUrl = URL_TYPES.has(resourceTypeKey(type));
  // Adding starts from what you paste (2026-11-20): a link or a command. The
  // title and type are guessed until you change them yourself.
  const linkFirst = !resource;
  const [source, setSource] = useState(initialSource);
  const [titleTouched, setTitleTouched] = useState(false);
  const [typeTouched, setTypeTouched] = useState(false);
  const sourceIsLink = isWebLink(source);
  const sourceIsCode = source.trim() !== "" && !sourceIsLink;
  // The native <dialog> moves focus to its Close button on open; put it where typing starts.
  useEffect(() => {
    const timer = window.setTimeout(() => document.getElementById(linkFirst && !initialSource ? "resource-source" : "resource-title")?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [linkFirst, initialSource]);

  function changeSource(next: string) {
    setSource(next);
    setError(undefined);
    const link = isWebLink(next);
    if (!titleTouched) setTitle(link ? guessTitleFromUrl(next) : "");
    if (!typeTouched) {
      const guess = guessResourceType(next, typeOptions);
      if (guess) setType(guess);
    }
  }

  function save() {
    setError(undefined);
    if (linkFirst && !source.trim()) { setError("Paste a link or a command first."); return; }
    if (linkFirst && !title.trim()) { setError(sourceIsLink ? "Give it a title." : "Say what the command does, so you can find it later."); return; }
    startTransition(async () => {
      const isCode = CODE_TYPES.has(resourceTypeKey(type));
      const values = linkFirst
        ? { type, title, description, url: sourceIsLink ? source.trim() : null, content: sourceIsLink ? "" : source.trim(), tags }
        : { type, title, description, url: url || null, content: isCode ? content : "", tags };
      const result = resource
        ? await updateResource({ resourceId: resource.id, ...values })
        : await createResource(values);
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      toast.success(resource ? "Resource updated" : "Resource added");
      onSaved();
    });
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={resource ? "Edit resource" : "Add to your library"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button onClick={save} loading={pending}><Check aria-hidden="true" />{resource ? "Save changes" : "Save resource"}</Button>
        </>
      }
    >
      {linkFirst ? (
      <div className="grid min-w-0 gap-4">
        <FormError>{error}</FormError>
        <Field label="Paste a link or a command" htmlFor="resource-source" required>
          <Textarea
            id="resource-source"
            autoFocus
            rows={sourceIsCode && source.includes("\n") ? 4 : 1}
            value={source}
            onChange={(event) => changeSource(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && sourceIsLink) { event.preventDefault(); document.getElementById("resource-title")?.focus(); } }}
            placeholder="https://… or kubectl get pods"
            className={cn("min-h-12 resize-y", sourceIsCode && "font-mono")}
          />
        </Field>
        {/* Every field shows from the start (2026-11-21): waiting for a paste hid title, description and tags. */}
        {source.trim() ? (
          <p className="-mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-accent-text">
            {sourceIsLink ? <ArrowUpRight className="size-4" aria-hidden="true" /> : <Clipboard className="size-4" aria-hidden="true" />}
            {sourceIsLink ? "A link: it gets an Open button." : "A command or code: it gets a Copy button."}
          </p>
        ) : null}
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_12rem]">
              <Field label="Title" htmlFor="resource-title" required hint={sourceIsLink && !titleTouched ? "Filled in from the link." : undefined}>
                <Input id="resource-title" value={title} onChange={(event) => { setTitle(event.target.value); setTitleTouched(true); }} placeholder={sourceIsLink ? "Name" : "What does it do?"} />
              </Field>
              <Field label="Type" htmlFor="resource-type" required hint={source.trim() && !typeTouched ? "Picked from what you pasted." : undefined}>
                <TypePicker id="resource-type" value={type} options={typeOptions} onChange={(next) => { setType(next); setTypeTouched(true); }} />
              </Field>
            </div>
            <Field label="Description" htmlFor="resource-description" hint="Optional.">
              <MarkdownEditor id="resource-description" compact ariaLabel="Description" value={description} onChange={setDescription} placeholder="What is it for? When do you use it?" minHeight="min-h-24" />
            </Field>
            <Field label="Tags" htmlFor="resource-tags" hint="Optional. Pick a saved tag, or type a new one and press Enter or comma.">
              <TagInput id="resource-tags" value={tags} onChange={setTags} suggestions={knownTags} />
            </Field>
      </div>
      ) : (
      <div className="grid min-w-0 gap-4">
        <FormError>{error}</FormError>
        <div className="grid gap-4 md:grid-cols-[12rem_minmax(0,1fr)]">
          <Field label="Resource type" htmlFor="resource-type" required>
            <TypePicker id="resource-type" value={type} options={typeOptions} onChange={setType} />
          </Field>
          <Field label={type === "App" ? "App name" : "Title"} htmlFor="resource-title" required>
            <Input id="resource-title" autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder={type === "Command" ? "Deploy the web app" : type === "App" ? "Figma" : "Resource name"} />
          </Field>
        </div>

        <Field label={expectsUrl ? "URL" : "Related URL (optional)"} htmlFor="resource-url">
          <Input id="resource-url" type="url" inputMode="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com" />
        </Field>

        {CODE_TYPES.has(resourceTypeKey(type)) ? (
          <>
            <Field label={type === "Command" ? "Command" : "Code or snippet"} htmlFor="resource-content">
              <Textarea id="resource-content" value={content} onChange={(event) => setContent(event.target.value)} rows={type === "Command" ? 3 : 5} className="font-mono" />
            </Field>
            <Field label="Description" htmlFor="resource-description">
              <Input id="resource-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What does it do?" />
            </Field>
          </>
        ) : (
          <Field label="Description" htmlFor="resource-description">
            <MarkdownEditor id="resource-description" ariaLabel="Description" value={description} onChange={setDescription} placeholder="What is this useful for? Any details worth remembering — links, images and files welcome." minHeight="min-h-28" />
          </Field>
        )}

        <Field label="Tags" htmlFor="resource-tags" hint="Pick a saved tag, or type a new one and press Enter or comma.">
          <TagInput id="resource-tags" value={tags} onChange={setTags} suggestions={knownTags} />
        </Field>
      </div>
      )}
    </Modal>
  );
}

/**
 * Resource type as a searchable dropdown — type "doc" to jump to
 * Documentation. MUI Autocomplete limited to the user's type list (no free text);
 * each option carries its type icon and colour.
 */
function TypePicker({ id, value, options, onChange }: { id: string; value: string; options: string[]; onChange: (next: string) => void }) {
  return (
    <Autocomplete<string, false, true, false>
      id={id}
      disableClearable
      autoHighlight
      openOnFocus
      value={value}
      // A type removed from the list stays selectable on a resource that has it.
      options={options.includes(value) ? options : [...options, value]}
      getOptionLabel={(option) => typeMeta(option).label}
      onChange={(_event, next) => onChange(next)}
      noOptionsText="No type matches"
      renderOption={({ key, ...props }, option) => {
        return (
          <li key={key} {...props} style={{ "--type": TYPE_ACCENT } as React.CSSProperties}>
            {/* Bare icon, no tile: colour comes from the app icon map; 20px at a lighter stroke reads crisper than 16px boxed. */}
            <span className="mr-3 inline-flex shrink-0 text-accent-text"><TypeIcon type={option} className="size-5" strokeWidth={1.75} /></span>
            {typeMeta(option).label}
          </li>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          slotProps={{
            ...params.slotProps,
            input: {
              ...params.slotProps.input,
              startAdornment: <span className="ml-1 inline-flex shrink-0 text-accent-text"><TypeIcon type={value} className="size-4" /></span>,
            },
          }}
        />
      )}
    />
  );
}

/** Shared delete handler for both card kinds. */
function useRemove(resource: ResourceItem) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState(false);
  function confirmRemove() {
    setAsking(false);
    startTransition(async () => {
      const result = await deleteResource({ resourceId: resource.id });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Resource deleted");
      router.refresh();
    });
  }
  const dialog = (
    <ConfirmationDialog
      open={asking}
      title={`Delete “${resource.title}”?`}
      description="It's removed from your library and favourites. This can't be undone."
      confirmLabel="Delete resource"
      destructive
      onConfirm={confirmRemove}
      onCancel={() => setAsking(false)}
    />
  );
  return { remove: () => setAsking(true), pending, dialog };
}

function FavoriteButton({ resource, className }: { resource: ResourceItem; className?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // The star flips at once; if the save fails, React drops it back when the transition ends.
  const [favorite, setFavorite] = useOptimistic(resource.favorite);
  return (
    <Button
      variant="ghost"
      size="sm"
      iconOnly
      aria-pressed={favorite}
      aria-label={favorite ? `Remove ${resource.title} from favourites` : `Add ${resource.title} to favourites`}
      title={favorite ? "Remove from favourites" : "Add to favourites"}
      onClick={() => {
        if (pending) return;
        startTransition(async () => {
          setFavorite(!favorite);
          const result = await toggleResourceFavorite({ resourceId: resource.id, favorite: !favorite });
          if (!result.ok) { toast.error(result.error.message); return; }
          router.refresh();
        });
      }}
      className={cn("relative z-10", favorite ? "text-warning" : "text-text-subtle hover:text-text", className)}
    >
      <Star aria-hidden="true" className={cn(favorite && "fill-current")} />
    </Button>
  );
}

function EditButton({ resource, onClick, className }: { resource: ResourceItem; onClick: () => void; className?: string }) {
  return (
    <Button variant="ghost" size="sm" iconOnly onClick={onClick} aria-label={`Edit ${resource.title}`} title="Edit" className={cn("relative z-10 text-text-subtle hover:text-text", className)}>
      <Pencil aria-hidden="true" />
    </Button>
  );
}

function DeleteButton({ resource, onClick, pending, className }: { resource: ResourceItem; onClick: () => void; pending: boolean; className?: string }) {
  return (
    <Button variant="ghost" size="sm" iconOnly loading={pending} onClick={onClick} aria-label={`Delete ${resource.title}`} title="Delete" className={cn("relative z-10 text-text-subtle hover:text-danger", className)}>
      <Trash2 aria-hidden="true" />
    </Button>
  );
}

/** What a resource is for (Copy or Open), then star, edit and delete. */
function ResourceActions({ resource, onEdit }: { resource: ResourceItem; onEdit: () => void }) {
  const { remove, pending, dialog } = useRemove(resource);
  const code = codeOf(resource);
  return (
    <div className="rf-actions">
      {code ? (
        <CopyButton value={code} label={`Copy ${resource.title}`} />
      ) : resource.url ? (
        <a href={resource.url} target="_blank" rel="noreferrer" className="rf-open" aria-label={`Open ${resource.title} (new tab)`}>
          <ArrowUpRight aria-hidden="true" />Open
        </a>
      ) : null}
      <FavoriteButton resource={resource} className="rf-icon" />
      <EditButton resource={resource} onClick={onEdit} className="rf-icon" />
      <DeleteButton resource={resource} onClick={remove} pending={pending} className="rf-icon" />
      {dialog}
    </div>
  );
}

const codeOf = (resource: ResourceItem) => (CODE_TYPES.has(resourceTypeKey(resource.type)) ? resource.content : "");

function Code({ resource }: { resource: ResourceItem }) {
  const code = codeOf(resource);
  return code ? <pre className="rf-code">{code}</pre> : null;
}

function Tags({ tags }: { tags: string[] }) {
  if (!tags.length) return null;
  return <p className="rf-tags">{tags.map((tag) => <span key={tag}>#{tag}</span>)}</p>;
}

/** One line of a white sheet: a module in a day, or a search result (`folder` = its type, in its colour). */
export function FolderRow({ resource, folder, onEdit }: { resource: ResourceItem; folder?: { label: string; tone: string }; onEdit: () => void }) {
  return (
    <li>
      <div className="min-w-0 flex-1">
        <h4>{resource.title}</h4>
        {folder ? (
          <p className="rf-where"><span data-folder={folder.tone}>{folder.label}</span>{resource.url ? safeHost(resource.url) : null}</p>
        ) : null}
        <Code resource={resource} />
        {resource.description ? <p className="line-clamp-3">{plainText(resource.description)}</p> : null}
      </div>
      <ResourceActions resource={resource} onEdit={onEdit} />
    </li>
  );
}

/** A resource as its own sheet of paper, for folders with a few things in them. */
export function FolderSheet({ resource, date, onEdit }: { resource: ResourceItem; date: string; onEdit: () => void }) {
  const title = <h3>{resource.title}</h3>;
  return (
    <li className="rf-sheet">
      {resource.url ? (
        <a href={resource.url} target="_blank" rel="noreferrer" className="rf-sheet-top">
          {title}
          <span>{safeHost(resource.url)}</span>
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      ) : <div className="rf-sheet-top">{title}</div>}
      <Code resource={resource} />
      {resource.description ? <MarkdownContent value={resource.description} className="line-clamp-4 text-md" /> : null}
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3">
        <p className="text-sm text-text-muted">{date}</p>
        <Tags tags={resource.tags} />
      </div>
      <ResourceActions resource={resource} onEdit={onEdit} />
    </li>
  );
}

/** Markdown description as one plain line (links and images reduced to their text). */
function plainText(markdown: string) {
  return markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      toast.error("Couldn't copy — select the text and copy it instead");
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }
  return (
    <button type="button" onClick={copy} aria-label={label} className="rf-open">
      {copied ? <Check aria-hidden="true" /> : <Clipboard aria-hidden="true" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export function safeHost(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}

/**
 * "Undo last email" for Gmail import (2026-11-20). It asks first, because it does
 * two things: deletes what that email added AND skips that email for good — it is
 * never imported again. Resources the user added themselves are never touched.
 */
export function GmailUndoButton({ messageId, added, className }: { messageId: string; added: number; className?: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [pending, startTransition] = useTransition();
  const things = `${added} ${added === 1 ? "resource" : "resources"}`;
  function confirm() {
    setAsking(false);
    startTransition(async () => {
      const result = await undoGmailImport({ messageId });
      if (!result.ok) { toast.error(result.error.message); return; }
      toast.success(`Removed ${result.data.removed}. That email won't be imported again.`);
      router.refresh();
    });
  }
  return (
    <>
      <button type="button" disabled={pending} onClick={() => setAsking(true)} className={cn("cursor-pointer font-semibold text-inherit underline underline-offset-4 disabled:opacity-60", className)}>
        Undo last email
      </button>
      <ConfirmationDialog
        open={asking}
        title={`Remove the ${things} from the last email?`}
        description={`They're deleted from your library, and that email is skipped from now on — it won't be imported again, even if you check Gmail again. Resources you added yourself aren't touched.`}
        confirmLabel={`Remove ${things}`}
        destructive
        onConfirm={confirm}
        onCancel={() => setAsking(false)}
      />
    </>
  );
}
