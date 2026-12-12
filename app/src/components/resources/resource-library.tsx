"use client";

import { formatDistanceToNow } from "date-fns";
import { ArrowUpRight, ChevronLeft, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, useTransition } from "react";

import { mergeResourceTypes, undoMergeResourceTypes } from "@/actions/content";
import { FolderRow, FolderSheet, GmailUndoButton, ResourceComposer, type ResourceItem } from "@/components/resources/resource-cards";
import { TypeIcon, TypeIconsProvider, type TypeIconMap } from "@/components/resources/type-icon";
import { SearchPill } from "@/components/shell/page-head";
import { toast } from "@/components/ui/toast";
import { STARRED_KEY, compareResourceDates, folderTones, isWebLink, matchesSearch, orderTypes, resourceDate, resourceTypeKey, typeMeta, typeSlug } from "@/lib/resource-types";

type Folder = { type: string; key: string; label: string; tone: string; items: ResourceItem[] };

/** The Gmail import that fills one folder, when Gmail is connected. */
export type LibraryGmail = { type: string; label: string; lastSyncAt: string | null; latest: { messageId: string; added: number } | null } | null;

/** Built-in types that hold the same kind of thing; the merge note offers to fold them into Links. */
const LOOK_ALIKE = ["Website", "Link", "Reference"];
const MERGE_HIDDEN_KEY = "worknest.resources.mergeHidden";
/** Papers showing above a folder, and days open in the Gmail folder before "Show older". */
const PAPERS = 4;
const DAYS = 4;
/** The last email's resources read as new for a week. */
const NEW_FOR_MS = 7 * 86_400_000;

/**
 * Resources as paper folders (2026-12-10, replaced the type rows + preview and the
 * type page's banner): one folder per type in its own colour, its newest resources
 * sticking out as papers that open in one click. An open folder (`/resources/<type>`)
 * keeps the others as tabs; the one Gmail fills is grouped by day, the rest are
 * sheets. The search box covers every folder, and a pasted link starts Add.
 */
export function ResourceLibrary({ resources, types: typeList, typeIcons, savedTags, gmail, open }: {
  resources: ResourceItem[];
  /** Profile → Dropdown lists → Resource types, in the user's order. */
  types: string[];
  typeIcons: TypeIconMap;
  savedTags: string[];
  gmail: LibraryGmail;
  /** The open folder's type key, `STARRED_KEY`, or null for the folders themselves. */
  open: string | null;
}) {
  const router = useRouter();
  const calendar = useCalendar();
  const [query, setQuery] = useState("");
  const [allDays, setAllDays] = useState(false);
  /** The Add popup (`type` "" = guess from what's pasted), or edit. */
  const [composing, setComposing] = useState<{ type: string; source?: string; resource?: ResourceItem } | null>(null);

  const sorted = useMemo(() => [...resources].sort(compareResourceDates), [resources]);
  const folders = useMemo<Folder[]>(() => {
    const gmailKey = gmail ? resourceTypeKey(gmail.type) : null;
    const used = orderTypes(typeList, sorted).filter((type) => sorted.some((item) => resourceTypeKey(item.type) === resourceTypeKey(type)) || resourceTypeKey(type) === open);
    // The folder Gmail fills leads, so new imports are the first thing on the page.
    used.sort((a, b) => Number(resourceTypeKey(b) === gmailKey) - Number(resourceTypeKey(a) === gmailKey));
    const tones = folderTones(used);
    return used.map((type) => {
      const key = resourceTypeKey(type);
      return { type, key, label: typeMeta(type).plural, tone: tones.get(key)!, items: sorted.filter((item) => resourceTypeKey(item.type) === key) };
    });
  }, [typeList, sorted, gmail, open]);
  const folderOf = (resource: ResourceItem) => folders.find((folder) => folder.key === resourceTypeKey(resource.type))!;

  const knownTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tag of resources.flatMap((resource) => resource.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    const used = [...counts.keys()].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || a.localeCompare(b));
    return [...used, ...savedTags.filter((tag) => !counts.has(tag))];
  }, [resources, savedTags]);

  // New = everything from the newest email's day, for a week.
  const newestEmail = sorted.find((item) => item.source === "gmail" && item.sourceEmailDate)?.sourceEmailDate ?? null;
  const newDay = newestEmail && calendar.now && calendar.now - Date.parse(newestEmail) < NEW_FOR_MS ? calendar.day(newestEmail) : null;
  const isNew = (item: ResourceItem) => newDay !== null && item.source === "gmail" && item.sourceEmailDate !== null && calendar.day(item.sourceEmailDate) === newDay;

  const starred = sorted.filter((item) => item.favorite);
  const searching = query.trim() !== "";
  const results = searching ? sorted.filter((item) => matchesSearch(item, query)) : [];
  const openFolder = folders.find((folder) => folder.key === open) ?? null;
  const dateLabel = (item: ResourceItem) => {
    const date = resourceDate(item);
    return date ? `${item.source === "gmail" ? "From email" : "Saved"} ${calendar.short(date)}` : "Date unknown";
  };
  const edit = (resource: ResourceItem) => () => setComposing({ type: resource.type, resource });

  function search(next: string) {
    // A pasted link (not one being typed) goes straight to Add.
    if (isWebLink(next) && next.length - query.length > 3) { setQuery(""); setComposing({ type: "", source: next.trim() }); return; }
    setQuery(next);
  }

  return (
    <TypeIconsProvider value={typeIcons}>
      <div className="rf">
        <header className="rf-head">
          <div>
            <h1>Resources</h1>
            <p>{count(resources.length, "resource")} in {count(folders.filter((folder) => folder.items.length).length, "folder")}</p>
          </div>
          <SearchPill id="resource-search" label="Search resources, or paste a link to add it" value={query} placeholder="Search, or paste a link to add it" onChange={search} shortcut className="rf-search" />
          <button type="button" onClick={() => setComposing({ type: openFolder?.type ?? "" })} className="rf-btn">
            <Plus aria-hidden="true" />Add resource
          </button>
        </header>

        {searching ? (
          <section className="rf-body" data-folder="stone" data-alone aria-label="Search results">
            <div className="rf-title">
              <h2 role="status">{results.length ? `${count(results.length, "result")} for “${query.trim()}”` : `Nothing matches “${query.trim()}”`}</h2>
              <button type="button" onClick={() => setQuery("")} className="rf-link">Clear search</button>
            </div>
            {results.length ? (
              <ul className="rf-rows">
                {results.map((item) => {
                  const folder = folderOf(item);
                  return <FolderRow key={item.id} resource={item} folder={folder} onEdit={edit(item)} />;
                })}
              </ul>
            ) : null}
          </section>
        ) : open !== null ? (
          <div>
            <nav aria-label="Folders" className="rf-tabs">
              <Link href="/resources" className="rf-all"><ChevronLeft aria-hidden="true" />All folders</Link>
              {folders.map((folder) => (
                <Link key={folder.key} href={`/resources/${typeSlug(folder.type)}`} data-folder={folder.tone} aria-current={folder.key === open ? "page" : undefined}>
                  {folder.label}<span>{folder.items.length}</span>
                </Link>
              ))}
              <Link href={`/resources/${STARRED_KEY}`} data-folder="stone" aria-current={openFolder ? undefined : "page"}>Starred<span>{starred.length}</span></Link>
            </nav>
            <section className="rf-body" data-folder={openFolder?.tone ?? "stone"} aria-label={openFolder?.label ?? "Starred"}>
              <div className="rf-title">
                <h2>{openFolder?.label ?? "Starred"}</h2>
                {openFolder && gmail && resourceTypeKey(gmail.type) === openFolder.key ? (
                  <>
                    <p>
                      From Gmail subjects starting “{gmail.label}”, plus anything you add.{" "}
                      <span suppressHydrationWarning>{gmail.lastSyncAt ? `Checked ${formatDistanceToNow(new Date(gmail.lastSyncAt), { addSuffix: true })}.` : "Not checked yet."}</span>
                    </p>
                    {gmail.latest ? <GmailUndoButton messageId={gmail.latest.messageId} added={gmail.latest.added} className="rf-link" /> : null}
                    <Link href="/profile?section=gmail" className="rf-link">Settings</Link>
                  </>
                ) : null}
              </div>
              {openFolder && openFolder.items.some((item) => item.source === "gmail") ? (
                <Days items={openFolder.items} calendar={calendar} all={allDays} onShowAll={() => setAllDays(true)} edit={edit} />
              ) : (openFolder?.items ?? starred).length ? (
                <ul className="rf-sheets">
                  {(openFolder?.items ?? starred).map((item) => <FolderSheet key={item.id} resource={item} date={dateLabel(item)} onEdit={edit(item)} />)}
                </ul>
              ) : (
                <p className="rf-empty">{openFolder ? "Nothing here yet. Paste a link in the box above to add one." : "Nothing starred yet. Use the star on any resource."}</p>
              )}
            </section>
          </div>
        ) : resources.length ? (
          <>
            <div className="rf-folders">
              {folders.map((folder) => {
                const fresh = folder.items.filter(isNew).length;
                const newest = resourceDate(folder.items[0]);
                return (
                  <section key={folder.key} className="rf-folder" data-folder={folder.tone} aria-label={folder.label}>
                    <p className="rf-tab">{count(folder.items.length, "resource")}</p>
                    <ul>
                      {folder.items.slice(0, PAPERS).map((item) => (
                        <li key={item.id}><Paper item={item} href={`/resources/${typeSlug(folder.type)}`} fresh={isNew(item)} /></li>
                      ))}
                    </ul>
                    <Link href={`/resources/${typeSlug(folder.type)}`} className="rf-front">
                      <h2>{folder.label}</h2>
                      <span>{fresh && newDay ? `${fresh} new on ${calendar.short(newestEmail!)}` : newest ? `Last saved ${calendar.short(newest)}` : ""}</span>
                      <TypeIcon type={folder.type} className="rf-mark" strokeWidth={1.6} />
                    </Link>
                  </section>
                );
              })}
            </div>
            <MergeNote groups={folders} />
          </>
        ) : (
          <section className="rf-body" data-folder="green" data-alone>
            <div className="rf-title"><h2>Start your first folder</h2></div>
            <p className="rf-empty">Links, commands, docs and tools you reach for, one folder per type. Paste a link in the box above to add one.</p>
          </section>
        )}

        {composing ? (
          <ResourceComposer
            // "" = the link-first form guesses; fall back to Link, then the list's first type.
            initialType={composing.type || typeList.find((type) => resourceTypeKey(type) === resourceTypeKey("Link")) || typeList[0] || "Other"}
            initialSource={composing.source}
            resource={composing.resource}
            knownTags={knownTags}
            typeOptions={typeList}
            onClose={() => setComposing(null)}
            onSaved={() => { setComposing(null); router.refresh(); }}
          />
        ) : null}
      </div>
    </TypeIconsProvider>
  );
}

const count = (value: number, word: string) => `${value} ${word}${value === 1 ? "" : "s"}`;

/** One paper above a folder: a link opens its site; a command or a note opens the folder. */
function Paper({ item, href, fresh }: { item: ResourceItem; href: string; fresh: boolean }) {
  const inner = <><b>{item.title}</b>{fresh ? <em>New</em> : null}</>;
  return item.url ? (
    <a href={item.url} target="_blank" rel="noreferrer">{inner}<ArrowUpRight aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span></a>
  ) : <Link href={href}>{inner}</Link>;
}

/** The folder Gmail fills: one sheet per email day, the date beside it. */
function Days({ items, calendar, all, onShowAll, edit }: { items: ResourceItem[]; calendar: Calendar; all: boolean; onShowAll: () => void; edit: (item: ResourceItem) => () => void }) {
  const days = new Map<string, ResourceItem[]>();
  for (const item of items) {
    const date = resourceDate(item);
    const key = date ? calendar.day(date) : "";
    days.set(key, [...(days.get(key) ?? []), item]);
  }
  const shown = [...days].slice(0, all ? undefined : DAYS);
  const hidden = items.length - shown.reduce((sum, [, list]) => sum + list.length, 0);
  return (
    <>
      {shown.map(([key, list]) => {
        const date = resourceDate(list[0]);
        return (
          <section key={key} className="rf-day">
            <h3>
              {date ? <><b>{calendar.part(date, { day: "numeric" })}</b><span>{calendar.part(date, { month: "short" })} <i>{calendar.part(date, { weekday: "long" })}</i></span></> : <span>No date</span>}
            </h3>
            <ul className="rf-rows">{list.map((item) => <FolderRow key={item.id} resource={item} onEdit={edit(item)} />)}</ul>
          </section>
        );
      })}
      {hidden > 0 ? <button type="button" onClick={onShowAll} className="rf-btn" data-tone="white">Show {hidden} older</button> : null}
    </>
  );
}

type Calendar = ReturnType<typeof useCalendar>;

/** The server renders UTC dates; once hydrated, use the browser's calendar as Gmail does. `now` is 0 until then. */
function useCalendar() {
  const now = useSyncExternalStore(noSubscribe, clientNow, () => 0);
  return useMemo(() => {
    const timeZone = now ? undefined : "UTC";
    const part = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone }).format(new Date(date));
    return {
      now,
      part,
      day: (date: string) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(date)),
      short: (date: string) => part(date, { day: "numeric", month: "short" }),
    };
  }, [now]);
}

/** Read once per visit: a snapshot has to be stable between renders. */
let openedAt = 0;
const clientNow = () => (openedAt ||= Date.now());

const noSubscribe = () => () => {};
function readMergeHidden() {
  try { return window.localStorage.getItem(MERGE_HIDDEN_KEY) === "1"; } catch { return false; }
}

/**
 * Website, Link and Reference hold the same kind of thing. When two or more are
 * in use, offer to fold them into Links (with Undo); "Keep separate" hides the
 * note on this browser.
 */
function MergeNote({ groups }: { groups: Folder[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [hiddenNow, setHidden] = useState(false);
  // Read after hydration (the server can't see this browser's choice).
  const hiddenBefore = useSyncExternalStore(noSubscribe, readMergeHidden, () => false);
  const hidden = hiddenNow || hiddenBefore;
  const alike = groups.filter((group) => LOOK_ALIKE.some((name) => resourceTypeKey(name) === resourceTypeKey(group.type)));
  if (hidden || alike.length < 2) return null;
  const into = alike.find((group) => resourceTypeKey(group.type) === resourceTypeKey("Link"))?.type ?? "Link";
  const items = alike.reduce((sum, group) => sum + group.items.length, 0);
  const names = alike.map((group) => typeMeta(group.type).plural);

  function merge() {
    startTransition(async () => {
      const result = await mergeResourceTypes({ from: alike.map((group) => group.type), into });
      if (!result.ok) { toast.error(result.error.message); return; }
      const undo = result.data.undo;
      toast.success(`Merged ${result.data.moved} into ${typeMeta(into).plural}. Your Profile type list is updated too.`, {
        // Long enough to read and change your mind; the default few seconds isn't.
        duration: 15_000,
        action: { label: "Undo", onClick: () => { void undoMergeResourceTypes(undo).then((back) => { if (!back.ok) toast.error(back.error.message); router.refresh(); }); } },
      });
      router.refresh();
    });
  }

  function keep() {
    try { window.localStorage.setItem(MERGE_HIDDEN_KEY, "1"); } catch { /* the note just comes back next visit */ }
    setHidden(true);
  }

  return (
    <div role="note" className="rf-note">
      <p className="min-w-56 flex-1 text-sm text-text">
        <b className="font-semibold">{names.join(", ")}</b> hold {items} {items === 1 ? "link" : "links"} between them and look alike. Merge them into <b className="font-semibold">{typeMeta(into).plural}</b> so there&apos;s one place to look?
      </p>
      <button type="button" disabled={pending} onClick={merge} className="rf-btn">Merge into {typeMeta(into).plural}</button>
      <button type="button" onClick={keep} className="rf-btn" data-tone="white">Keep separate</button>
    </div>
  );
}
