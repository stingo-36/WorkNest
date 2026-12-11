"use client";

import { Reorder, useDragControls } from "framer-motion";
import { Check, GripVertical, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { resourceTypeKey } from "@/lib/resource-types";
import { addPerson, addProject, addTag, deleteAllTags, deleteTag, setResourceTypeIcon, removePerson, removeProject, renameTag, resetOrderedList, setOrderedList } from "@/actions/user-lists";
import { cn } from "@/components/cn";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Input } from "@/components/ui/input";
import { NoteIconPicker } from "@/components/notes/NoteIconPicker";
import { iconRefKey, parseIconRef, TypeIcon, TypeIconsProvider } from "@/components/resources/type-icon";
import { toast } from "@/components/ui/toast";
import type { NoteIconRef } from "@/lib/note-icons";

/** Row controls (× ✎ 🗑): full strength — dimmed controls read as disabled. */
const ROW_CONTROL = "text-current md:size-7";

type Result<T> = { ok: true; data: T } | { ok: false; error: { message: string } };

/** Run a list action, toast failures, refresh the page data on success. */
function useListAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function run<T>(action: () => Promise<Result<T>>, onDone: (data: T) => void, success?: string) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) { toast.error(result.error.message); return; }
      onDone(result.data);
      if (success) toast.success(success);
      router.refresh();
    });
  }
  return { run, pending };
}

/** The "add one" row shared by every editor. */
function AddRow({ id, label, placeholder, pending, onAdd, leading }: { id: string; label: string; placeholder: string; pending: boolean; onAdd: (value: string) => void; /** e.g. the icon picker for a new resource type */ leading?: React.ReactNode }) {
  const [value, setValue] = useState("");
  function add() {
    const next = value.trim();
    // The button stays live (a greyed CTA reads as broken); empty → point at the field.
    if (!next) { document.getElementById(id)?.focus(); return; }
    onAdd(next);
    setValue("");
  }
  return (
    <div className="pb-add">
      {leading}
      <label htmlFor={id} className="sr-only">{label}</label>
      <input
        id={id}
        value={value}
        maxLength={60}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }}
      />
      <button type="button" onClick={add} disabled={pending} aria-label={label} title="Add"><Plus aria-hidden="true" /></button>
    </div>
  );
}

/** How often a name is used: just the number, spelled out for screen readers and on hover. */
function UseCount({ count, one, many }: { count: number; one: string; many: string }) {
  const text = count ? `${count} ${count === 1 ? one : many}` : "Not used yet";
  return <span className="pb-count" title={text}><span aria-hidden="true">{count}</span><span className="sr-only">{text}</span></span>;
}

/** Which `?section=` scrolls to each ordered list. */
const LIST_ID = { FollowUpChannel: "channels", ResourceType: "resource-types", DefaultMeeting: "meetings" } as const;

/** One list on the Profile board (2026-12-10): a block in its own colour. Not clipped, so the icon picker can open out of it. */
export function ListCard({ id, title, tone, count, action, children }: { id: string; title: string; tone: number; count: number; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={`profile-${id}`} aria-label={title} data-tone={tone} className="pb-list">
      <header><h3>{title} <span>{count}</span></h3>{action}</header>
      {children}
    </section>
  );
}

// --- ordered option lists (channels, resource types, default meetings) ----------

export type OrderedKind = "FollowUpChannel" | "ResourceType" | "DefaultMeeting";

/**
 * Add, remove and drag to reorder a dropdown's options. Every change saves at
 * once. Removing an option never touches records that already use it.
 *
 * Reordering: drag the ⋮⋮ handle (mouse or touch), or focus it and press ↑ / ↓.
 */
export function OrderedListEditor({
  kind,
  tone,
  title,
  initial,
  customized,
  addPlaceholder,
  icons: initialIcons,
}: {
  kind: OrderedKind;
  tone: number;
  title: string;
  initial: string[];
  /** False while the built-in defaults are in use (offers no reset). */
  customized: boolean;
  addPlaceholder: string;
  /** Resource types only: each row gets an icon picker (type → "library:Name"). */
  icons?: Record<string, string>;
}) {
  const [values, setValues] = useState(initial);
  const [icons, setIcons] = useState(initialIcons ?? {});
  // Icon chosen for the type being added; applied once it is in the list.
  const [newIcon, setNewIcon] = useState<NoteIconRef | null>(null);
  const [isCustom, setIsCustom] = useState(customized);
  // What the server last confirmed — a drag only saves if the order really changed.
  const saved = useRef(initial);
  const { run, pending } = useListAction();

  function save(next: string[], message: string) {
    const previous = saved.current;
    setValues(next); // optimistic; restored on failure below
    run(
      async () => {
        const result = await setOrderedList({ kind, values: next });
        if (!result.ok) setValues(previous);
        return result;
      },
      (confirmed) => { saved.current = confirmed; setValues(confirmed); setIsCustom(true); },
      message,
    );
  }

  function saveOrderIfChanged(order: string[]) {
    if (order.join("\u0000") !== saved.current.join("\u0000")) save(order, "Order saved");
  }

  function moveByKey(index: number, by: -1 | 1) {
    const target = index + by;
    if (target < 0 || target >= values.length) return;
    const next = [...values];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    save(next, "Order saved");
  }

  return (
    <ListCard
      id={LIST_ID[kind]}
      title={title}
      tone={tone}
      count={values.length}
      action={
        isCustom ? (
          <Button
            size="xs"
            variant="ghost"
            iconOnly
            className={ROW_CONTROL}
            disabled={pending}
            aria-label={`Reset ${title} to the built-in list`}
            title="Back to the built-in list"
            onClick={() => run(() => resetOrderedList({ kind }), (defaults) => { saved.current = defaults; setValues(defaults); setIsCustom(false); }, "Reset to defaults")}
          >
            <RotateCcw aria-hidden="true" />
          </Button>
        ) : null
      }
    >
      {values.length === 0 ? (
        <p className="pb-none">Empty — add the first option below.</p>
      ) : (
        <Reorder.Group
          as="ol"
          axis="y"
          values={values}
          onReorder={setValues}
          aria-label={`${title} — drag to reorder`}
          className="pb-rows" data-pending={pending || undefined}
        >
          {values.map((value, index) => (
            <OrderedRow
              key={value}
              value={value}
              index={index}
              total={values.length}
              pending={pending}
              onDragEnd={() => saveOrderIfChanged(values)}
              onMove={(by) => moveByKey(index, by)}
              onRemove={() => save(values.filter((item) => item !== value), `Removed “${value}”`)}
              icon={
                initialIcons ? (
                  <TypeIconsProvider value={icons}>
                    <TypeIconButton
                      type={value}
                      value={parseIconRef(icons[value])}
                      disabled={pending}
                      onChange={(icon) => run(() => setResourceTypeIcon({ type: value, icon: icon ? iconRefKey(icon) : null }), setIcons, icon ? `Icon updated for “${value}”` : `“${value}” back to its default icon`)}
                    />
                  </TypeIconsProvider>
                ) : null
              }
            />
          ))}
        </Reorder.Group>
      )}
      <AddRow
        id={`add-${kind}`}
        label={`Add to ${title}`}
        placeholder={addPlaceholder}
        pending={pending}
        onAdd={(value) => {
          // Resource types compare by how they read on screen ("Website" shows as "Websites").
          const same = (item: string) => (kind === "ResourceType" ? resourceTypeKey(item) === resourceTypeKey(value) : item.toLowerCase() === value.toLowerCase());
          const existing = values.find(same);
          if (existing) { toast.error(existing === value ? `“${value}” is already in the list` : `“${value}” is already in the list as “${existing}”`); return; }
          save([...values, value], `Added “${value}”`);
          if (initialIcons && newIcon) {
            const icon = iconRefKey(newIcon);
            setNewIcon(null);
            run(() => setResourceTypeIcon({ type: value, icon }), setIcons);
          }
        }}
        leading={
          initialIcons ? (
            <NoteIconPicker
              value={newIcon}
              onChange={setNewIcon}
              label="Icon for the new type"
              align="start"
              disabled={pending}
              triggerClassName="size-11 shrink-0 rounded-xl border-transparent bg-transparent"
            />
          ) : null
        }
      />
    </ListCard>
  );
}

/** One draggable option: grip handle · (icon) · name · remove. Position is announced on the handle, not shown. */
function OrderedRow({
  value,
  index,
  total,
  pending,
  onDragEnd,
  onMove,
  onRemove,
  icon,
}: {
  value: string;
  index: number;
  total: number;
  pending: boolean;
  onDragEnd: () => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
  /** Optional icon control shown before the name (resource types). */
  icon?: React.ReactNode;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={value}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDragEnd}
      // Lifted look while dragging; the list never scrolls sideways.
      whileDrag={{ scale: 1.02, boxShadow: "var(--sh-md)" }}
      className="pb-row pb-row-drag"
    >
      <button
        type="button"
        aria-label={`Reorder ${value}: drag, or press up and down arrow keys. Position ${index + 1} of ${total}.`}
        title="Drag to reorder"
        disabled={pending}
        onPointerDown={(event) => controls.start(event)}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp") { event.preventDefault(); onMove(-1); }
          if (event.key === "ArrowDown") { event.preventDefault(); onMove(1); }
        }}
        className="pb-grip"
      >
        <GripVertical className="size-4" aria-hidden="true" />
      </button>
      {icon}
      <span className="pb-name" title={value}>{value}</span>
      <Button size="xs" variant="ghost" iconOnly className={cn(ROW_CONTROL, "hover:text-danger")} disabled={pending} aria-label={`Remove ${value}`} title="Remove" onClick={onRemove}>
        <X aria-hidden="true" />
      </Button>
    </Reorder.Item>
  );
}

// --- projects ---------------------------------------------------------------------

export type ProjectOption = { name: string; tickets: number; saved: boolean };

/** Project suggestions: names on tickets plus ones added here. Removing only stops suggesting it. */
export function ProjectListEditor({ initial }: { initial: ProjectOption[] }) {
  const [projects, setProjects] = useState(initial);
  const { run, pending } = useListAction();

  return (
    <ListCard id="projects" title="Projects and sites" tone={0} count={projects.length}>
      {projects.length === 0 ? (
        <p className="pb-none">No projects yet — add one below.</p>
      ) : (
        <ul className="pb-rows" data-pending={pending || undefined}>
          {projects.map((project) => (
            <li key={project.name} className="pb-row">
              <span className="pb-name" title={project.name}>{project.name}</span>
              <UseCount count={project.tickets} one="ticket" many="tickets" />
              <Button size="xs" variant="ghost" iconOnly className={cn(ROW_CONTROL, "hover:text-danger")} disabled={pending} aria-label={`Remove ${project.name}`} onClick={() => run(() => removeProject({ name: project.name }), setProjects, `Removed “${project.name}”`)}>
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <AddRow id="add-project" label="Add a project" placeholder="Add a project" pending={pending} onAdd={(name) => run(() => addProject({ name }), setProjects, `Added “${name}”`)} />
    </ListCard>
  );
}

export type PersonOption = { name: string; followUps: number; saved: boolean };

/** Tracker → Follow-ups → "Who" suggestions. Same shape as projects. */
export function PeopleListEditor({ initial }: { initial: PersonOption[] }) {
  const [people, setPeople] = useState(initial);
  const { run, pending } = useListAction();

  return (
    <ListCard id="people" title="People" tone={3} count={people.length}>
      {people.length === 0 ? (
        <p className="pb-none">No people yet — add one below.</p>
      ) : (
        <ul className="pb-rows" data-pending={pending || undefined}>
          {people.map((person) => (
            <li key={person.name} className="pb-row">
              <span className="pb-name" title={person.name}>{person.name}</span>
              <UseCount count={person.followUps} one="follow-up" many="follow-ups" />
              <Button size="xs" variant="ghost" iconOnly className={cn(ROW_CONTROL, "hover:text-danger")} disabled={pending} aria-label={`Remove ${person.name}`} onClick={() => run(() => removePerson({ name: person.name }), setPeople, `Removed “${person.name}”`)}>
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <AddRow id="add-person" label="Add a person" placeholder="Add a person" pending={pending} onAdd={(name) => run(() => addPerson({ name }), setPeople, `Added “${name}”`)} />
    </ListCard>
  );
}

// --- tags -----------------------------------------------------------------------

export type TagUsage = { tag: string; count: number };

/**
 * One tag vocabulary (notes or resources). Rename and delete apply to every
 * item carrying the tag; "add" saves a tag as a suggestion before it's used.
 */
export function TagListEditor({ kind, title, tone, noun, initial }: { kind: "NoteTag" | "ResourceTag"; title: string; tone: number; noun: { one: string; many: string }; initial: TagUsage[] }) {
  const [tags, setTags] = useState(initial);
  const [editing, setEditing] = useState<{ tag: string; value: string } | null>(null);
  const [confirming, setConfirming] = useState<TagUsage | null>(null);
  const [confirmingAll, setConfirmingAll] = useState(false);
  const { run, pending } = useListAction();
  const usedOn = tags.filter((item) => item.count > 0).length;

  function rename() {
    if (!editing) return;
    const to = editing.value.trim();
    if (!to || to === editing.tag) { setEditing(null); return; }
    const from = editing.tag;
    run(() => renameTag({ kind, from, to }), (next) => { setTags(next); setEditing(null); }, `Renamed #${from}`);
  }

  return (
    <ListCard
      id={kind === "NoteTag" ? "note-tags" : "resource-tags"}
      title={title}
      tone={tone}
      count={tags.length}
      action={tags.length ? (
        <Button size="xs" variant="ghost" iconOnly className={cn(ROW_CONTROL, "hover:text-danger")} disabled={pending} aria-label={`Delete all ${title.toLowerCase()}`} title="Delete all" onClick={() => setConfirmingAll(true)}>
          <Trash2 aria-hidden="true" />
        </Button>
      ) : null}
    >
      {tags.length === 0 ? (
        <p className="pb-none">No tags yet. Add one below, or tag a {noun.one} and it shows up here.</p>
      ) : (
        <ul className="pb-rows" data-pending={pending || undefined}>
          {tags.map((item) => (
            <li key={item.tag} className="pb-row">
              {editing?.tag === item.tag ? (
                <>
                  <label htmlFor={`rename-${kind}-${item.tag}`} className="sr-only">New name for #{item.tag}</label>
                  <Input
                    id={`rename-${kind}-${item.tag}`}
                    autoFocus
                    value={editing.value}
                    maxLength={40}
                    className="min-w-0 flex-1"
                    // Old name pre-selected, so typing replaces it.
                    onFocus={(event) => event.target.select()}
                    onChange={(event) => setEditing({ tag: item.tag, value: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") { event.preventDefault(); rename(); }
                      if (event.key === "Escape") { event.preventDefault(); setEditing(null); }
                    }}
                  />
                  <Button size="xs" variant="ghost" iconOnly className={ROW_CONTROL} onClick={rename} disabled={pending} aria-label="Save new name"><Check aria-hidden="true" /></Button>
                  <Button size="xs" variant="ghost" iconOnly className={ROW_CONTROL} onClick={() => setEditing(null)} aria-label="Cancel rename"><X aria-hidden="true" /></Button>
                </>
              ) : (
                <>
                  <span className="pb-name" title={item.tag}>{item.tag}</span>
                  <UseCount count={item.count} one={noun.one} many={noun.many} />
                  <Button size="xs" variant="ghost" iconOnly className={ROW_CONTROL} disabled={pending} aria-label={`Rename #${item.tag}`} title="Rename" onClick={() => setEditing({ tag: item.tag, value: item.tag })}>
                    <Pencil aria-hidden="true" />
                  </Button>
                  <Button size="xs" variant="ghost" iconOnly className={cn(ROW_CONTROL, "hover:text-danger")} disabled={pending} aria-label={`Delete #${item.tag}`} title="Delete" onClick={() => setConfirming(item)}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <AddRow id={`add-${kind}`} label={`Add a ${noun.one} tag`} placeholder="Add a tag" pending={pending} onAdd={(tag) => run(() => addTag({ kind, tag }), setTags, `Added #${tag.toLowerCase()}`)} />

      <ConfirmationDialog
        open={confirming !== null}
        title={`Delete #${confirming?.tag ?? ""}?`}
        description={
          confirming?.count
            ? `It will be removed from ${confirming.count} ${confirming.count === 1 ? noun.one : noun.many}. The ${noun.many} themselves stay.`
            : "It's not used anywhere yet."
        }
        confirmLabel="Delete tag"
        destructive
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          const tag = confirming?.tag;
          setConfirming(null);
          if (tag) run(() => deleteTag({ kind, tag }), setTags, `Deleted #${tag}`);
        }}
      />

      <ConfirmationDialog
        open={confirmingAll}
        title={`Delete all ${tags.length} ${tags.length === 1 ? "tag" : "tags"}?`}
        description={
          usedOn
            ? `Every tag is removed from every ${noun.one} that has one (${usedOn} of these tags are in use). The ${noun.many} themselves stay. This can't be undone.`
            : "None of them are used yet. This can't be undone."
        }
        confirmLabel="Delete all tags"
        destructive
        onCancel={() => setConfirmingAll(false)}
        onConfirm={() => {
          setConfirmingAll(false);
          run(() => deleteAllTags({ kind }), setTags, "All tags deleted");
        }}
      />
    </ListCard>
  );
}

/** The icon control on a resource-type row: shows the current icon (picked or guessed); click to choose another. */
function TypeIconButton({ type, value, disabled, onChange }: { type: string; value: NoteIconRef | null; disabled: boolean; onChange: (icon: NoteIconRef | null) => void }) {
  return (
    <NoteIconPicker
      value={value}
      onChange={onChange}
      label={`Icon for ${type}`}
      align="start"
      disabled={disabled}
      triggerClassName="size-11 rounded-md border-transparent bg-transparent md:size-7"
      placeholder={<TypeIcon type={type} className="size-[18px]" />}
    />
  );
}
