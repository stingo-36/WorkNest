"use client";

import { differenceInCalendarDays, format, getDaysInYear, parseISO } from "date-fns";
import { Award, FileText, Loader2, Paperclip, Pencil, Plus, Trash2, UploadCloud, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { createAchievement, deleteAchievement, deleteAchievementFile, updateAchievement } from "@/actions/achievements";
import { cn } from "@/components/cn";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { MarkdownContent, MarkdownEditor } from "@/components/work-log/markdown-editor";
import { toast } from "@/components/ui/toast";
import { formatBytes } from "@/components/work-log/attachment-utils";

export type AchievementFileItem = { id: string; name: string; size: number };
export type AchievementItem = {
  id: string;
  title: string;
  type: string;
  status: "InProgress" | "Completed";
  assignedBy: string | null;
  /** "YYYY-MM-DD" or "" */
  startDate: string;
  endDate: string;
  description: string;
  files: AchievementFileItem[];
};

type Draft = Omit<AchievementItem, "id" | "files" | "assignedBy"> & { assignedBy: string };

const TYPES = ["Certification", "Course", "Award", "Hackathon", "Promotion", "Other"];
const MAX_BYTES = 10 * 1024 * 1024;
const EMPTY: Draft = { title: "", type: "Certification", status: "Completed", assignedBy: "", startDate: "", endDate: "", description: "" };

const fileHref = (id: string) => `/api/achievement-files/${id}`;
const fmtDay = (key: string) => format(parseISO(key), "d MMM yyyy");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Inclusive day count, the way a course "from the 20th to the 8th" is counted. */
function durationDays(start: string, end: string) {
  if (!start || !end) return null;
  const days = differenceInCalendarDays(parseISO(end), parseISO(start)) + 1;
  return days > 0 ? days : null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Colours follow the order things happened, so neighbours differ (globals.css, data-tone). */
const TONES = [0, 2, 3, 5, 4, 1, 6];
const IMAGE = /\.(png|jpe?g|webp|gif|avif)$/i;

/** One achievement placed on its year: where its bar starts and how wide it is, in % of the year. */
type Placed = { item: AchievementItem; year: number | null; left: number; width: number; days: number | null; month: string; tone: number; sortKey: string };

/**
 * Where an achievement sits. With both dates (or a start and still going) the bar is as
 * long as it took; with one date it fills that month; with none, a month and year in
 * the title ("Heroes of the month October 2026") place it. Otherwise it has no year.
 */
function place(item: AchievementItem, todayKey: string): Omit<Placed, "tone"> {
  const going = item.status === "InProgress";
  const end = item.startDate && going ? (todayKey > item.startDate ? todayKey : item.startDate) : item.endDate;
  const days = durationDays(item.startDate, item.startDate && going ? end : item.endDate);
  if (item.startDate && end && days) {
    const year = Number(end.slice(0, 4));
    const total = getDaysInYear(new Date(year, 0, 1));
    const at = (key: string) => (differenceInCalendarDays(parseISO(key), new Date(year, 0, 1)) / total) * 100;
    const right = Math.min(100, at(end) + 100 / total);
    const left = Math.min(Math.max(0, at(item.startDate)), 94);
    return { item, year, left, width: Math.max(6, right - left), days, month: MONTHS[Number(end.slice(5, 7)) - 1], sortKey: item.startDate };
  }
  let key = (item.endDate || item.startDate).slice(0, 7);
  if (!key) {
    const named = item.title.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(20\d\d)\b/i);
    if (named) key = `${named[2]}-${String(MONTHS.findIndex((month) => month.toLowerCase() === named[1].toLowerCase()) + 1).padStart(2, "0")}`;
  }
  if (!key) return { item, year: null, left: 0, width: 0, days: null, month: "", sortKey: "9999" };
  const month = Number(key.slice(5, 7)) - 1;
  return { item, year: Number(key.slice(0, 4)), left: (month / 12) * 100, width: 100 / 12, days: null, month: MONTHS[month], sortKey: key };
}

/**
 * /achievements — each year laid out by month (2026-12-10): a bar per achievement, as
 * long as it took, and the chosen one open underneath with its certificate. Details
 * save through server actions; files upload to a route handler afterwards (actions
 * cap bodies at 1 MB).
 */
export function AchievementsBoard({ initial }: { initial: AchievementItem[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<AchievementItem | "new" | null>(null);
  const [deleting, setDeleting] = useState<AchievementItem | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);

  const todayKey = format(new Date(), "yyyy-MM-dd");
  const placed: Placed[] = initial
    .map((item) => place(item, todayKey))
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map((entry, index) => ({ ...entry, tone: TONES[index % TONES.length] }));
  // Newest year first; the ones without any date come last.
  const years = [...new Set(placed.map((entry) => entry.year))].sort((a, b) => (b ?? 0) - (a ?? 0));
  const newest = placed.filter((entry) => entry.year === years[0]).at(-1);
  const open = placed.find((entry) => entry.item.id === chosen) ?? newest;

  const completed = initial.filter((item) => item.status === "Completed").length;
  const going = initial.length - completed;
  const days = initial.reduce((total, item) => total + (durationDays(item.startDate, item.endDate) ?? 0), 0);

  function choose(id: string) {
    setChosen(id);
    // On a phone the details open below the list, so bring them into view.
    requestAnimationFrame(() => document.getElementById("achievement-open")?.scrollIntoView({ block: "nearest" }));
  }

  async function confirmDelete() {
    if (!deleting) return;
    const result = await deleteAchievement({ achievementId: deleting.id });
    if (!result.ok) { toast.error(result.error.message); return; }
    toast.success("Achievement deleted");
    setDeleting(null);
    router.refresh();
  }

  return (
    <div className="ay tk-focus">
      <header className="ay-head">
        <div>
          <h1>Achievements</h1>
          <p>{initial.length ? [`${completed} completed`, going ? `${going} in progress` : "", days ? `${plural(days, "day")} of effort` : ""].filter(Boolean).join(", ") : "Certifications, courses and awards, with the certificate to prove it."}</p>
        </div>
        {initial.length ? <Button size="lg" onClick={() => setEditing("new")}><Plus aria-hidden="true" />Add achievement</Button> : null}
      </header>

      {initial.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No achievements yet"
          description="Add a certification or course you've finished, and attach the certificate."
          action={<Button onClick={() => setEditing("new")}><Plus aria-hidden="true" />Add achievement</Button>}
        />
      ) : (
        years.map((year) => (
          <section key={year ?? "none"} aria-labelledby={`achievements-${year ?? "none"}`} className="ay-year" data-undated={year === null || undefined}>
            <h2 id={`achievements-${year ?? "none"}`}>{year ?? "No date"}</h2>
            <div className="ay-grid">
              {year ? (
                <ol className="ay-months" aria-hidden="true">
                  {MONTHS.map((month, index) => <li key={month} data-now={todayKey.startsWith(`${year}-${String(index + 1).padStart(2, "0")}`) || undefined}>{month[0]}<span>{month.slice(1)}</span></li>)}
                </ol>
              ) : null}
              <ul className="ay-bars">
                {placed.filter((entry) => entry.year === year).map((entry) => (
                  <li key={entry.item.id}>
                    <AchievementBar entry={entry} open={entry === open} onOpen={() => choose(entry.item.id)} />
                  </li>
                ))}
              </ul>
            </div>
            {open?.year === year ? <AchievementDetail entry={open} onEdit={() => setEditing(open.item)} onDelete={() => setDeleting(open.item)} /> : null}
          </section>
        ))
      )}

      {editing ? <AchievementDialog item={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}

      <ConfirmationDialog
        open={deleting !== null}
        title="Delete this achievement?"
        description={deleting ? `“${deleting.title}”${deleting.files.length ? ` and ${plural(deleting.files.length, "file")}` : ""} will be removed. This can't be undone.` : undefined}
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

function AchievementBar({ entry: { item, left, width, days, month, tone }, open, onOpen }: { entry: Placed; open: boolean; onOpen: () => void }) {
  // Bars late in the year keep their title on the left, where there's room.
  const flip = left > 50;
  const short = (key: string) => format(parseISO(key), "d MMM");
  const when = item.status === "InProgress" ? "In progress"
    : item.startDate && item.endDate ? `${short(item.startDate)} – ${short(item.endDate)}`
    : item.assignedBy ? `From ${item.assignedBy}` : item.type;
  const style = {
    "--ay-left": `${left}%`,
    "--ay-span": `${width}%`,
    "--ay-before": `${flip ? 100 - left - width : left}%`,
    "--ay-width": `${(width / (flip ? left + width : 100 - left)) * 100}%`,
  } as React.CSSProperties;
  return (
    <button type="button" aria-pressed={open} onClick={onOpen} data-tone={tone} data-flip={flip || undefined} data-undated={!width || undefined} style={style} className="ay-bar">
      {width ? <span className="ay-length">{days ? <><b>{days}</b> {days === 1 ? "day" : "days"}</> : <b>{month}</b>}</span> : null}
      <span className="ay-name"><b>{item.title}</b><span>{when}</span></span>
    </button>
  );
}

function AchievementDetail({ entry: { item, days, tone }, onEdit, onDelete }: { entry: Placed; onEdit: () => void; onDelete: () => void }) {
  const done = item.status === "Completed";
  const facts = [
    item.startDate ? { label: "Started", value: fmtDay(item.startDate) } : null,
    item.endDate ? { label: done ? "Finished" : "Due", value: fmtDay(item.endDate) } : null,
    days ? { label: done ? "Took" : "So far", value: plural(days, "day") } : null,
    item.assignedBy ? { label: "Assigned by", value: item.assignedBy } : null,
    { label: "Type", value: item.type },
  ].filter((fact): fact is { label: string; value: string } => fact !== null);
  const picture = item.files.find((file) => IMAGE.test(file.name));

  return (
    <article id="achievement-open" className="ay-open" data-tone={tone} aria-label={item.title}>
      {picture ? (
        <a href={fileHref(picture.id)} target="_blank" rel="noopener noreferrer" className="ay-photo" aria-label={`Open ${picture.name}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a private file served by our own route */}
          <img src={fileHref(picture.id)} alt="" />
        </a>
      ) : (
        <div className="ay-doc" aria-hidden="true"><span>{item.type}</span><b>{item.title}</b><Award strokeWidth={1.5} /></div>
      )}
      <div className="ay-info">
        <h3>{item.title}</h3>
        {item.description ? <MarkdownContent value={item.description} className="mt-2 max-w-[65ch] text-md" /> : null}
        <dl>
          {facts.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}
        </dl>
        <div className="ay-actions">
          {item.files.map((file) => (
            <a key={file.id} href={fileHref(file.id)} target="_blank" rel="noopener noreferrer" data-main title={`${file.name}, ${formatBytes(file.size)}`}>
              <FileText aria-hidden="true" />
              <span>{item.files.length === 1 ? "View certificate" : file.name}</span>
            </a>
          ))}
          <button type="button" onClick={onEdit} aria-label={`Edit ${item.title}`}><Pencil aria-hidden="true" />Edit</button>
          <button type="button" onClick={onDelete} aria-label={`Delete ${item.title}`}><Trash2 aria-hidden="true" />Delete</button>
        </div>
      </div>
    </article>
  );
}

function AchievementDialog({ item, onClose }: { item: AchievementItem | null; onClose: () => void }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(item ? { ...item, assignedBy: item.assignedBy ?? "" } : EMPTY);
  const [files, setFiles] = useState<AchievementFileItem[]>(item?.files ?? []);
  const [staged, setStaged] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [saving, startSaving] = useTransition();
  const [removingId, setRemovingId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const days = durationDays(draft.startDate, draft.endDate);
  const types = TYPES.includes(draft.type) ? TYPES : [draft.type, ...TYPES];

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: "" }));
  };

  function stage(list: FileList | null) {
    const picked = Array.from(list ?? []);
    const tooBig = picked.find((file) => file.size > MAX_BYTES);
    if (tooBig) toast.error(`“${tooBig.name}” is larger than 10 MB`);
    setStaged((current) => [...current, ...picked.filter((file) => file.size <= MAX_BYTES)].slice(0, 10));
    if (fileRef.current) fileRef.current.value = "";
  }

  async function removeSaved(file: AchievementFileItem) {
    setRemovingId(file.id);
    const result = await deleteAchievementFile({ fileId: file.id });
    setRemovingId(null);
    if (!result.ok) { toast.error(result.error.message); return; }
    setFiles((current) => current.filter((entry) => entry.id !== file.id));
    router.refresh();
  }

  function save() {
    setFormError(undefined);
    startSaving(async () => {
      const data = { ...draft, assignedBy: draft.assignedBy, startDate: draft.startDate || null, endDate: draft.endDate || null };
      const result = item ? await updateAchievement({ achievementId: item.id, data }) : await createAchievement(data);
      if (!result.ok) {
        setErrors(result.error.fields ?? {});
        if (!result.error.fields) setFormError(result.error.message);
        return;
      }

      if (staged.length > 0) {
        const form = new FormData();
        staged.forEach((file) => form.append("files", file));
        try {
          const response = await fetch(`/api/achievements/${result.data.id}/files`, { method: "POST", body: form });
          if (!response.ok) {
            const body = await response.json().catch(() => ({}));
            toast.error(`Saved, but the upload failed: ${body.error ?? "try again"}`);
          }
        } catch {
          toast.error("Saved, but the upload failed — check your connection");
        }
      }

      toast.success(item ? "Achievement updated" : "Achievement added");
      router.refresh();
      onClose();
    });
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      eyebrow="Achievements"
      title={item ? "Edit achievement" : "Add achievement"}
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button loading={saving} onClick={save}>{item ? "Save changes" : "Add achievement"}</Button>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <FormError>{formError}</FormError>
        <Field label="Title" htmlFor="achievement-title" required error={errors.title}>
          <Input id="achievement-title" value={draft.title} maxLength={160} placeholder="e.g. AWS Cloud Practitioner Certification" aria-invalid={errors.title ? true : undefined} onChange={(event) => set("title", event.target.value)} autoFocus />
        </Field>

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Type" htmlFor="achievement-type">
            <Select id="achievement-type" value={draft.type} onChange={(event) => set("type", event.target.value)}>
              {types.map((type) => <option key={type} value={type}>{type}</option>)}
            </Select>
          </Field>
          <Field label="Status" htmlFor="achievement-status">
            <Select id="achievement-status" value={draft.status} onChange={(event) => set("status", event.target.value as Draft["status"])}>
              <option value="Completed">Completed</option>
              <option value="InProgress">In progress</option>
            </Select>
          </Field>
          <Field label="Start date" htmlFor="achievement-start" error={errors.startDate}>
            <Input id="achievement-start" type="date" value={draft.startDate} onChange={(event) => set("startDate", event.target.value)} />
          </Field>
          <Field label="End date" htmlFor="achievement-end" error={errors.endDate} hint={days ? `Duration: ${days} ${days === 1 ? "day" : "days"}` : undefined}>
            <Input id="achievement-end" type="date" value={draft.endDate} aria-invalid={errors.endDate ? true : undefined} onChange={(event) => set("endDate", event.target.value)} />
          </Field>
        </div>

        <Field label="Assigned by" htmlFor="achievement-assigned" hint="Optional — e.g. your manager, if it was a goal.">
          <Input id="achievement-assigned" value={draft.assignedBy} maxLength={80} onChange={(event) => set("assignedBy", event.target.value)} />
        </Field>

        <Field label="Description" htmlFor="achievement-description" error={errors.description}>
          <MarkdownEditor id="achievement-description" ariaLabel="Description" value={draft.description} onChange={(value) => set("description", value.slice(0, 5000))} placeholder="What it covered — links, images and files welcome." minHeight="min-h-24" />
        </Field>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-text">Files</span>
          {files.length > 0 || staged.length > 0 ? (
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
              {files.map((file) => (
                <FileRow key={file.id} name={file.name} meta={formatBytes(file.size)} href={fileHref(file.id)} busy={removingId === file.id} onRemove={() => void removeSaved(file)} />
              ))}
              {staged.map((file, index) => (
                <FileRow key={`${file.name}-${index}`} name={file.name} meta={`${formatBytes(file.size)} · uploads when you save`} onRemove={() => setStaged((current) => current.filter((_, i) => i !== index))} />
              ))}
            </ul>
          ) : null}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className={cn("flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border-strong/50 bg-surface px-4 py-4 text-sm font-semibold text-text transition-colors duration-150 hover:border-primary")}
          >
            <UploadCloud className="size-4 text-accent-text" aria-hidden="true" />
            Attach certificate
            <span className="font-normal text-text-muted">· PDF or image, up to 10 MB</span>
          </button>
          <input ref={fileRef} type="file" multiple accept=".pdf,image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => stage(event.target.files)} />
        </div>
      </form>
    </Modal>
  );
}

function FileRow({ name, meta, href, busy, onRemove }: { name: string; meta: string; href?: string; busy?: boolean; onRemove: () => void }) {
  return (
    <li className="flex items-center gap-2.5 px-3 py-2">
      <Paperclip className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-semibold text-text hover:text-accent-text">{name}</a>
        ) : (
          <span className="block truncate text-sm font-semibold text-text">{name}</span>
        )}
        <span className="block truncate text-xs text-text-muted">{meta}</span>
      </div>
      <Button variant="ghost" size="sm" iconOnly className="text-text" aria-label={`Remove ${name}`} title={`Remove ${name}`} disabled={busy} onClick={onRemove}>
        {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <X aria-hidden="true" />}
      </Button>
    </li>
  );
}
