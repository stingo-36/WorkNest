"use client";

import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { format, isValid, isWeekend, parse, subYears } from "date-fns";

import { listWorkLogs } from "@/actions/worklog";
import { cn } from "@/components/cn";
import { DAY_LABEL, type DayType } from "@/components/work-log/day-type";

export type StripTile = {
  /** YYYY-MM-DD */
  key: string;
  number: string;
  weekday: string;
  /** "Wednesday 9 December", for screen readers and search. */
  name: string;
  /** Ticket keys, "Holiday", "Nothing yet" … */
  label: string;
  state: "logged" | "missing" | "today" | "future";
  unsaved: boolean;
};

/** What a logged day says on its tile: its tickets, else its type, else that it exists. */
export function tileLabel(ticketKeys: string[], dayType: DayType): string {
  if (dayType !== "Work") return DAY_LABEL[dayType];
  if (!ticketKeys.length) return "Logged";
  return ticketKeys.length > 2 ? `${ticketKeys.slice(0, 2).join(", ")} +${ticketKeys.length - 2}` : ticketKeys.join(", ");
}

const DATE_FORMATS = ["d MMM yyyy", "d MMMM yyyy", "d MMM", "d MMMM", "MMM d", "MMMM d", "yyyy-MM-dd"];

/** "9 nov" → the latest 9 November that isn't in the future. */
function typedDate(query: string): Date | null {
  const today = new Date();
  for (const pattern of DATE_FORMATS) {
    const date = parse(query, pattern, today);
    if (!isValid(date) || date.getFullYear() < 2000) continue;
    const past = date > today ? subYears(date, 1) : date;
    return isWeekend(past) ? null : past;
  }
  return null;
}

type Found = { query: string; tiles: StripTile[] | null };

/**
 * The sprint's days as tiles, with arrows to the sprints around it and a search
 * over every log (tickets, meetings, notes) or a date.
 */
export function SprintStrip({
  title,
  detail,
  tiles,
  selected,
  onSelect,
  prevHref,
  nextHref,
}: {
  title: string;
  detail: string;
  tiles: StripTile[];
  selected: string | null;
  onSelect: (key: string) => void;
  prevHref: string;
  nextHref: string | null;
}) {
  const router = useRouter();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState<Found>({ query: "", tiles: [] });
  const query = typed.trim();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!query) return;
    let current = true;
    const timer = setTimeout(async () => {
      const result = await listWorkLogs({ search: query, take: 10 }).catch(() => null);
      if (!current) return;
      setFound({
        query,
        tiles: result?.ok
          ? result.data.items.map((log) => {
              const key = new Date(log.date).toISOString().slice(0, 10);
              const day = new Date(`${key}T00:00:00`);
              return { key, number: format(day, "d"), weekday: format(day, "MMM"), name: format(day, "EEEE d MMMM yyyy"), label: tileLabel(log.ticketUpdates.map((update) => update.ticket.ticketId), log.dayType), state: "logged", unsaved: false };
            })
          : null,
      });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  const searching = query.length > 0;
  const ready = found.query === query;
  let shown = tiles;
  if (searching) {
    const date = typedDate(query);
    const byDate = tiles.filter((tile) => tile.state !== "future" && tile.name.toLowerCase().includes(query.toLowerCase()));
    if (date) {
      const key = format(date, "yyyy-MM-dd");
      if (!byDate.some((tile) => tile.key === key)) byDate.push({ key, number: format(date, "d"), weekday: format(date, "MMM"), name: format(date, "EEEE d MMMM yyyy"), label: "Open this day", state: "logged", unsaved: false });
    }
    const matches = ready ? (found.tiles ?? []) : [];
    // A log found by search knows its tickets, so it wins over the bare date.
    shown = [...matches, ...byDate.filter((tile) => !matches.some((match) => match.key === tile.key))].slice(0, 10);
  }

  function pick(key: string) {
    setTyped("");
    if (tiles.some((tile) => tile.key === key)) onSelect(key);
    else router.push(`/work-logs?day=${key}`);
  }

  const status = !searching ? detail : !ready ? "Searching…" : found.tiles === null ? "Search didn’t work. Try again." : shown.length ? `${shown.length} ${shown.length === 1 ? "day" : "days"}, newest first` : "No day matches that search.";

  return (
    <section className="dw-strip" aria-labelledby={`${id}-title`}>
      <div className="dw-strip-head">
        <div className="min-w-0 flex-[1_1_14rem]">
          <h2 id={`${id}-title`} className="dw-h2">{searching ? "Search results" : title}</h2>
          <p className="text-sm text-text-muted" role="status">{status}</p>
        </div>
        <div className="flex min-w-0 items-center gap-2 max-md:w-full">
          <label className="dw-search">
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">Find a day or ticket</span>
            <input
              ref={inputRef}
              type="search"
              value={typed}
              autoComplete="off"
              placeholder="Find a day or ticket"
              onChange={(event) => setTyped(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setTyped("");
                else if (event.key === "Enter" && shown[0] && searching) pick(shown[0].key);
              }}
            />
          </label>
          <nav className="flex shrink-0 gap-2" aria-label="Sprints">
            <Link href={prevHref} aria-label="Previous sprint" title="Previous sprint" className="dw-arrow"><ChevronLeft className="size-4" aria-hidden="true" /></Link>
            {nextHref ? (
              <Link href={nextHref} aria-label="Next sprint" title="Next sprint" className="dw-arrow"><ChevronRight className="size-4" aria-hidden="true" /></Link>
            ) : (
              <span className="dw-arrow" data-off aria-hidden="true"><ChevronRight className="size-4" /></span>
            )}
          </nav>
        </div>
      </div>
      {shown.length ? (
        <ol className="dw-days">
          {shown.map((tile) => (
            <li key={tile.key}>
              <button
                type="button"
                className={cn("dw-day", tile.unsaved && "dw-day-unsaved")}
                data-state={tile.state}
                disabled={tile.state === "future"}
                aria-pressed={tile.key === selected}
                onClick={() => pick(tile.key)}
              >
                <span className="sr-only">{tile.name}: </span>
                <b aria-hidden="true">{tile.number}</b>
                <span aria-hidden="true">{tile.weekday}</span>
                <em>{tile.unsaved ? "Not saved" : tile.label}</em>
              </button>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
