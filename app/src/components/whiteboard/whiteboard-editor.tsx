"use client";

import { ArrowLeft, Loader2, Pencil } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

import { TicketId } from "@/components/ui/badge";
import { SaveStatusIndicator, SaveStatusProvider, useSaveState } from "@/components/work-log/save-status";

import { BoardDetailsDialog } from "./board-dialogs";
import type { SavedScene, TicketChoice } from "./types";

/** Excalidraw needs the browser (canvas, window), and is big: only board pages load it. */
const ExcalidrawCanvas = dynamic(() => import("./excalidraw-canvas"), {
  ssr: false,
  loading: () => (
    <div className="wb-loading" role="status">
      <Loader2 className="animate-spin" aria-hidden="true" />
      Opening the board…
    </div>
  ),
});

/** The workspace's dark mode (the `dark` class on <html>, set by ThemeSync). */
function useDarkWorkspace() {
  return useSyncExternalStore(
    (notify) => {
      const observer = new MutationObserver(notify);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      return () => observer.disconnect();
    },
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
}

/** Closing the tab mid-save asks first. */
function GuardUnsaved() {
  const { pendingCount, savingCount } = useSaveState();
  const busy = pendingCount + savingCount > 0;
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);
  return null;
}

export type EditorBoard = { id: string; title: string; template: string; ticket: TicketChoice | null; scene: SavedScene | null };

/** /whiteboard/[id]: the board's name and ticket over a full-height canvas. */
export function WhiteboardEditor({ board, tickets }: { board: EditorBoard; tickets: TicketChoice[] | null }) {
  const dark = useDarkWorkspace();
  const [editing, setEditing] = useState(false);

  return (
    <SaveStatusProvider>
      <GuardUnsaved />
      <div className="tk-focus wb-editor">
        <header className="wb-bar">
          <Link href="/whiteboard" className="wb-back" aria-label="All boards" title="All boards">
            <ArrowLeft aria-hidden="true" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1>{board.title}</h1>
            {board.ticket ? (
              <p className="wb-ticket">
                <TicketId>{board.ticket.ticketId}</TicketId> <span>{board.ticket.title}</span>
              </p>
            ) : null}
          </div>
          <SaveStatusIndicator className="max-md:hidden" />
          <button type="button" className="wb-details" onClick={() => setEditing(true)}>
            <Pencil aria-hidden="true" />
            <span className="max-xs:sr-only">Details</span>
          </button>
        </header>
        <div className="wb-canvas">
          <ExcalidrawCanvas boardId={board.id} name={board.title} template={board.template} initialScene={board.scene} dark={dark} />
        </div>
        <SaveStatusIndicator className="md:hidden" />
      </div>
      <BoardDetailsDialog board={editing ? board : null} onClose={() => setEditing(false)} tickets={tickets} />
    </SaveStatusProvider>
  );
}
