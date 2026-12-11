import { format } from "date-fns";
import { ArrowUpRight, FileText } from "lucide-react";
import Link from "next/link";

import { UnstarButton } from "@/components/favourites/unstar-button";
import { NoteIcon } from "@/components/notes/NoteIcon";
import { OPEN_ON_LISTS } from "@/lib/follow-ups";
import { noteAccent, noteCover } from "@/lib/note-colors";
import { prisma } from "@/lib/prisma";
import { markdownPreview } from "@/lib/rich-text";
import { requireUserId } from "@/lib/session";

import "./favourites.css";

export const metadata = { title: "Favourites" };

type Show = "all" | "important" | "notes" | "resources";
const SHOWS = new Set<Show>(["all", "important", "notes", "resources"]);

const KIND = { FollowUp: "Follow-up", Task: "To-do", Note: "Note" } as const;

/** What each group is called, and where its stars are given. */
const GROUPS = {
  important: { title: "Important", from: "Star a to-do, follow-up or note.", href: "/tracker", go: "Open Tracker" },
  notes: { title: "Notes", from: "Star a notebook you come back to.", href: "/notes", go: "Open Notes" },
  resources: { title: "Resources", from: "Star a link, command or snippet.", href: "/resources", go: "Open Resources" },
} as const;

/**
 * Everything you've starred, in one place (Graphite and ice, 2026-12-11): text tabs
 * (`?show=`), then a white panel per kind. On All, Important leads with Notes and
 * Resources beside it; a tab shows its one panel in two columns. Titles open the
 * thing itself, the star takes it off the page (with Undo).
 */
export default async function FavouritesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show: rawShow } = await searchParams;
  const show: Show = SHOWS.has(rawShow as Show) ? (rawShow as Show) : "all";
  const userId = await requireUserId();
  const [notes, resources, tracker] = await Promise.all([
    prisma.note.findMany({
      where: { userId, deletedAt: null, favorite: true },
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, description: true, iconName: true, iconLibrary: true, updatedAt: true, _count: { select: { sections: true } } },
    }),
    prisma.resource.findMany({
      where: { userId, favorite: true },
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, description: true, type: true, url: true, content: true },
    }),
    prisma.followUp.findMany({
      where: { userId, pinned: true, ...OPEN_ON_LISTS },
      orderBy: [{ dueDate: "asc" }, { updatedAt: "desc" }],
      select: { id: true, kind: true, subject: true, person: true, dueDate: true },
    }),
  ]);
  const total = notes.length + resources.length + tracker.length;

  const today = format(new Date(), "yyyy-MM-dd");
  const items: Record<keyof typeof GROUPS, React.ReactNode[]> = {
    important: tracker.map((entry) => {
      // Due dates are calendar days stored at UTC midnight: read the day, not the instant.
      const day = entry.dueDate?.toISOString().slice(0, 10) ?? null;
      // A personal to-do keeps its details under its first line.
      const title = entry.subject.split("\n")[0];
      return (
        <Item
          key={entry.id}
          href={`/tracker?open=${entry.id}`}
          star={<UnstarButton kind="entry" id={entry.id} title={title} />}
          title={title}
          meta={[KIND[entry.kind], entry.person].filter(Boolean).join(" · ")}
          due={day ? { text: format(new Date(`${day}T00:00:00`), "EEE d MMM"), late: entry.kind === "Task" && day < today } : null}
        />
      );
    }),
    notes: notes.map((note) => {
      return (
        <Item
          key={note.id}
          href={`/notes/${note.id}`}
          star={<UnstarButton kind="notebook" id={note.id} title={note.title} />}
          tile={
            <span className="fv-cover" style={noteCover(noteAccent(note.iconName, note.id)) as React.CSSProperties}>
              <NoteIcon icon={note.iconLibrary && note.iconName ? { library: note.iconLibrary, name: note.iconName } : null} className="size-5" fallback={<FileText className="size-5" />} />
            </span>
          }
          title={note.title}
          meta={`${note._count.sections} ${note._count.sections === 1 ? "section" : "sections"} · ${format(note.updatedAt, "d MMM")}`}
          description={note.description}
        />
      );
    }),
    resources: resources.map((resource) => {
      const code = resource.type === "Command" || resource.type === "Snippet";
      const external = Boolean(resource.url) && !code;
      return (
        <Item
          key={resource.id}
          href={external ? resource.url! : "/resources"}
          external={external}
          star={<UnstarButton kind="resource" id={resource.id} title={resource.title} />}
          tile={<span className="fv-tile" data-code={code || undefined}>{code ? ">_" : initials(resource.title)}</span>}
          title={resource.title}
          meta={external ? host(resource.url!) : resource.type}
          description={code ? null : markdownPreview(resource.description)}
          code={code ? resource.content : null}
        />
      );
    }),
  };
  const tabs = [
    { key: "all", label: "All", count: total, href: "/favourites" },
    ...(Object.keys(GROUPS) as Array<keyof typeof GROUPS>).map((key) => ({ key, label: GROUPS[key].title, count: items[key].length, href: `/favourites?show=${key}` })),
  ];
  const group = (key: keyof typeof GROUPS) => <Group key={key} {...GROUPS[key]} id={key}>{items[key]}</Group>;

  return (
    <div className="tk-focus fv">
      <header>
        <p>Everything you starred, in one place.</p>
        <h1>Favourites</h1>
      </header>
      <nav aria-label="Favourites" className="fv-tabs">
        {tabs.map((tab) => (
          <Link key={tab.key} href={tab.href} aria-current={tab.key === show ? "page" : undefined}>
            {tab.label}
            {tab.count ? <span>{tab.count}</span> : null}
          </Link>
        ))}
      </nav>

      {show !== "all" ? <div className="fv-one">{group(show)}</div> : total === 0 ? (
        <section aria-labelledby="fv-none" className="fv-panel fv-none">
          <h2 id="fv-none">Nothing starred yet</h2>
          <p>Press the star on anything you want to keep close and it shows up here.</p>
          <ul>
            {Object.values(GROUPS).map((item) => (
              <li key={item.href}>
                <h3>{item.title}</h3>
                <p>{item.from}</p>
                <Link href={item.href} className="fv-link">{item.go}</Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <div className="fv-cols">
          {group("important")}
          <div>{group("notes")}{group("resources")}</div>
        </div>
      )}
    </div>
  );
}

/** One white panel: title, a link to where its stars come from, then its rows. */
function Group({ id, title, from, href, go, children }: { id: string; title: string; from: string; href: string; go: string; children: React.ReactNode[] }) {
  return (
    <section aria-labelledby={`fv-${id}`} className="fv-panel">
      <div className="fv-head"><h2 id={`fv-${id}`}>{title}</h2><Link href={href} className="fv-link">{go}</Link></div>
      {children.length ? <ul>{children}</ul> : <p className="fv-empty">Nothing here yet. {from}</p>}
    </section>
  );
}

/** One starred thing: its tile, title (the link covers the row), what it is, and its star. */
function Item({ href, external = false, star, tile, title, meta, due, description, code }: {
  href: string;
  external?: boolean;
  star: React.ReactNode;
  tile?: React.ReactNode;
  title: string;
  meta: string;
  due?: { text: string; late: boolean } | null;
  description?: string | null;
  code?: string | null;
}) {
  return (
    <li className="fv-item">
      {tile ? <span aria-hidden="true">{tile}</span> : null}
      <div className="min-w-0 flex-1">
        <h3>
          {external ? (
            <a href={href} target="_blank" rel="noreferrer">
              {title}
              <ArrowUpRight className="ml-1 inline size-[0.85em]" strokeWidth={2.2} aria-hidden="true" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : <Link href={href}>{title}</Link>}
        </h3>
        <p>{meta}{due ? <>{" · "}<span data-late={due.late || undefined}>{due.late ? `Late, ${due.text}` : due.text}</span></> : null}</p>
        {description ? <p className="line-clamp-2">{description}</p> : null}
        {code ? <div className="fv-code"><code className="line-clamp-2">{code}</code></div> : null}
      </div>
      {star}
    </li>
  );
}

/** "UI Skills" → "UI", "Awesome DESIGN.md" → "AD" — same rule as the Resources cards. */
function initials(title: string) {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words[0].length <= 2) return words[0].toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function host(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}
