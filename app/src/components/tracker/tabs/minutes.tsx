"use client";

import { Hash, Plus } from "lucide-react";
import { useContext, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { cn } from "@/components/cn";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { TagInput } from "@/components/ui/tag-input";
import { UpdateEditor, type EditorValue } from "@/components/tracker/update-editor";
import { ActionPill, Empty, FavouriteToggle, FinishedGroup, ListsContext, MOM_TAG, PILL, PILL_INK, PersonAutocomplete, PillPanel, StarTool, ToolButton, type TrackerEntry, byCompleted, isOpen, markOpen, matches, meetingOf, momTitle, noteTags, useCreate, useFocusInPopup } from "@/components/tracker/kit";

/** Used tags first (most used first), then saved-but-unused ones from Profile. */
export function mergeTags(used: string[], saved: string[]) {
  return [...used, ...saved.filter((tag) => !used.includes(tag))];
}

/** Minutes by meeting: favourites, then a group per month, newest meeting first. */
function byMonth(entries: TrackerEntry[]) {
  const groups = new Map<string, TrackerEntry[]>();
  const sorted = [...entries].sort((a, b) => Number(b.pinned) - Number(a.pinned) || meetingOf(b).day.localeCompare(meetingOf(a).day));
  for (const entry of sorted) {
    const label = entry.pinned ? "Favourites" : format(parseISO(meetingOf(entry).day), "MMMM yyyy");
    groups.set(label, [...(groups.get(label) ?? []), entry]);
  }
  return [...groups];
}

/**
 * Minutes of meetings (2026-12-11; was a list of notes): who filter and New minutes
 * above one list, each row led by the meeting's day. The header's search covers the
 * text too, so the tab has no second one. The composer opens in a popup.
 */
export function MinutesList({ entries, suggestions, today, needle, onOpen }: { entries: TrackerEntry[]; suggestions: string[]; today: string; needle: string; onOpen: (entry: TrackerEntry) => void }) {
  const [filter, setFilter] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  // People first, then any tags the user added ("#client").
  const filters = useMemo(() => {
    const open = entries.filter(isOpen);
    const people = [...new Set(open.flatMap((entry) => meetingOf(entry).person ?? []))].sort((a, b) => a.localeCompare(b));
    return [...people, ...noteTags(open).flatMap(([tag]) => (tag === MOM_TAG ? [] : `#${tag}`))];
  }, [entries]);
  const active = filter && filters.includes(filter) ? filter : null;
  const { groups, archived } = useMemo(() => {
    const found = entries.filter((entry) => matches(entry, needle));
    const shown = found.filter((entry) => isOpen(entry) && (!active || (active.startsWith("#") ? entry.tags.includes(active.slice(1)) : meetingOf(entry).person === active)));
    return { groups: byMonth(shown), archived: found.filter((entry) => !isOpen(entry)).sort(byCompleted) };
  }, [entries, needle, active]);

  const row = (entry: TrackerEntry) => <MinutesRow key={entry.id} entry={entry} onOpen={() => onOpen(entry)} />;

  return (
    <div className="min-w-0">
      <div className="tkd-bar-row">
        {filters.length > 1 ? (
          <div role="group" aria-label="Show meetings with" className="tkd-filter">
            <button type="button" aria-pressed={!active} onClick={() => setFilter(null)}>All</button>
            {filters.map((name) => <button key={name} type="button" aria-pressed={active === name} onClick={() => setFilter(active === name ? null : name)}>{name}</button>)}
          </div>
        ) : <p>Minutes of your meetings</p>}
        <button type="button" onClick={() => setAdding(true)} className={cn(PILL, PILL_INK, "gap-2")}>
          <Plus className="size-4.5" strokeWidth={2.4} aria-hidden="true" />
          New minutes
        </button>
      </div>
      {groups.length ? (
        <div className="tkd-panel tkd-notes">
          {groups.map(([label, items]) => (
            <section key={label} aria-label={label}>
              <h2>{label}</h2>
              <ol>{items.map(row)}</ol>
            </section>
          ))}
        </div>
      ) : <Empty>{needle || active ? "Nothing matches." : "No minutes yet. Press New minutes after your next meeting."}</Empty>}
      <FinishedGroup verb="archived" entries={archived} today={today} needle={needle} render={row} />
      {adding ? (
        <Modal open size="lg" onClose={() => setAdding(false)} title="New minutes">
          <AddMinutes suggestions={suggestions.filter((tag) => tag !== MOM_TAG)} today={today} onSaved={() => setAdding(false)} />
        </Modal>
      ) : null}
    </div>
  );
}

/** `onSaved` set = it lives in the New minutes popup: panels open in the flow (the popup body would clip a floating one). */
function AddMinutes({ suggestions, today, onSaved }: { suggestions: string[]; today: string; onSaved?: () => void }) {
  const { people } = useContext(ListsContext);
  const [person, setPerson] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState<EditorValue>({ doc: null, text: "", hasContent: false });
  // Remounting the editor (new key) is how it clears after a save.
  const [editorKey, setEditorKey] = useState(0);
  const [date, setDate] = useState(today);
  const [tags, setTags] = useState<string[]>([]);
  const [pinned, setPinned] = useState(false);
  const [panel, setPanel] = useState(false);
  useFocusInPopup("add-note-person", Boolean(onSaved));
  const { create, pending, error, setError } = useCreate(() => {
    setSubject(""); setBody({ doc: null, text: "", hasContent: false }); setEditorKey((key) => key + 1);
    setDate(today); setTags([]); setPinned(false); setPanel(false); setPerson("");
    onSaved?.();
  });

  function save() {
    if (pending) return;
    if (!person.trim()) { setError("Who was the meeting with?"); document.getElementById("add-note-person")?.focus(); return; }
    if (!date) { setError("Pick the meeting date"); document.getElementById("add-note-day")?.focus(); return; }
    // Without a title it gets "Meeting with Ashwini on 4 Nov 2026".
    const title = subject.trim() || momTitle(person.trim(), date);
    create(
      {
        kind: "Note",
        subject: title.slice(0, 300),
        person: person.trim(),
        ...(body.hasContent ? { doc: body.doc, note: body.text } : {}),
        channel: "Other",
        // The meeting's day: now when it's today, else midday of the chosen day (no timezone drift).
        occurredAt: date !== today ? new Date(`${date}T12:00:00`).toISOString() : null,
        tags: [MOM_TAG, ...tags.filter((tag) => tag !== MOM_TAG)],
      },
      pinned,
    );
  }

  return (
    <form aria-label="Add minutes" onSubmit={(event) => { event.preventDefault(); save(); }} className={cn("relative", onSaved && "tk-inline-panels")}>
      <div className="mb-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_12rem]">
        <Field label="With" htmlFor="add-note-person" required>
          <PersonAutocomplete id="add-note-person" value={person} options={people} onChange={(next) => { setPerson(next); setError(undefined); }} />
        </Field>
        <Field label="Meeting date" htmlFor="add-note-day" required>
          <Input id="add-note-day" type="date" value={date} max={today} onChange={(event) => { setDate(event.target.value); setError(undefined); }} />
        </Field>
      </div>
      <div className="tk-field flex flex-col rounded-2xl border border-border-strong bg-surface">
        <label htmlFor="add-note" className="sr-only">Title (optional)</label>
        <input
          id="add-note"
          autoComplete="off"
          value={subject}
          maxLength={300}
          placeholder={person.trim() && date ? momTitle(person.trim(), date) : "Title (optional), filled in from who and when"}
          onChange={(event) => { setSubject(event.target.value); setError(undefined); }}
          className="min-w-0 border-b border-border bg-transparent px-5 pt-4 pb-3 text-lg font-semibold text-text outline-none placeholder:font-medium placeholder:text-text-muted"
        />
        <UpdateEditor key={editorKey} id="add-note-body" label="Minutes" placeholder="Attendees, discussion, decisions, action items… paste formatted text, images or files" minHeight="min-h-40" onChange={setBody} onSubmit={save} />
        <div className="flex flex-wrap items-center gap-1 border-t border-border py-1.5 pr-1.5 pl-2">
          <ToolButton label={tags.length ? `Tags: ${tags.join(", ")}` : "Add a tag"} expanded={panel} onClick={() => setPanel(!panel)} className={tags.length ? "text-text" : undefined}>
            <Hash className="size-5" strokeWidth={1.8} aria-hidden="true" />
            {tags.length ? <span className="max-w-48 truncate">{tags.map((tag) => `#${tag}`).join(" ")}</span> : null}
          </ToolButton>
          <StarTool value={pinned} onChange={setPinned} />
          <span className="ml-auto text-sm text-text-subtle max-md:hidden">⌘/Ctrl + Enter</span>
          <button type="submit" disabled={pending} className="ml-2 h-11 shrink-0 cursor-pointer rounded-full bg-sidebar px-5 text-md font-semibold text-sidebar-fg transition-colors duration-150 hover:bg-sidebar-3 disabled:cursor-wait disabled:opacity-60 max-md:ml-auto">
            Save minutes
          </button>
        </div>
      </div>
      {panel ? (
        <PillPanel label="Tags" onClose={() => setPanel(false)}>
          <Field label="Tags" htmlFor="add-note-tags" hint="Enter or comma adds a tag.">
            <TagInput id="add-note-tags" value={tags} onChange={setTags} suggestions={suggestions} placeholder="e.g. drupal, deploy" />
          </Field>
        </PillPanel>
      ) : null}
      {error ? <p className="mt-2 px-1 text-base font-medium text-danger" role="alert">{error}</p> : null}
    </form>
  );
}

/** A meeting: its day, what it was, who it was with. The minutes stay inside (owner, 2026-10-14). */
function MinutesRow({ entry, onOpen }: { entry: TrackerEntry; onOpen: () => void }) {
  const archived = !isOpen(entry);
  const { day, title, person } = meetingOf(entry);
  const when = parseISO(day);
  const about = [
    // Always, even when the title already names them, so every row reads the same (owner, 2026-12-17).
    person ? `With ${person}` : "",
    entry.updates.length ? "" : "Nothing written yet",
    ...entry.tags.flatMap((tag) => (tag === MOM_TAG ? [] : `#${tag}`)),
  ].filter(Boolean).join(" · ");
  return (
    <li className="tkd-note">
      <time dateTime={day} suppressHydrationWarning><b>{format(when, "d")}</b> {format(when, entry.pinned || archived ? "MMM" : "EEE")}</time>
      <div className="min-w-0">
        <button type="button" onClick={onOpen} className={cn("tkd-title tap-area", archived && "text-text-muted")}>{title}</button>
        {about ? <p className="tkd-status">{about}</p> : null}
      </div>
      {archived ? <ActionPill label="Restore" action={markOpen(entry)} success="Restored" /> : <FavouriteToggle entry={entry} />}
    </li>
  );
}
