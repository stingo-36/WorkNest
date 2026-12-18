"use client";

import { Copy, PenTool, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { deleteWhiteboard, duplicateWhiteboard } from "@/actions/whiteboards";
import { TicketId } from "@/components/ui/badge";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { toast } from "@/components/ui/toast";
import { templateFor } from "@/lib/whiteboard-templates";

import { BoardDetailsDialog, NewBoardDialog } from "./board-dialogs";
import type { BoardSummary, TicketChoice } from "./types";

const edited = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }).format(new Date(iso));

/** The SVG picture as an image, so nothing in it can run. */
const previewSrc = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** /whiteboard: your boards, newest first, and "New board". */
export function WhiteboardLibrary({ boards, tickets }: { boards: BoardSummary[]; tickets: TicketChoice[] | null }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<BoardSummary | null>(null);
  const [deleting, setDeleting] = useState<BoardSummary | null>(null);
  const [, start] = useTransition();

  const duplicate = (board: BoardSummary) =>
    start(async () => {
      const result = await duplicateWhiteboard({ whiteboardId: board.id });
      if (!result.ok) return void toast.error(result.error.message);
      toast.success(`Copied “${board.title}”`);
      router.refresh();
    });

  const remove = async () => {
    if (!deleting) return;
    const result = await deleteWhiteboard({ whiteboardId: deleting.id });
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    toast.success(`Deleted “${deleting.title}”`);
    setDeleting(null);
    router.refresh();
  };

  return (
    <div className="tk-focus wb">
      <header className="wb-head">
        <div>
          <p>Draw how things fit together, then keep it.</p>
          <h1>Whiteboard</h1>
        </div>
        {boards.length ? (
          <button type="button" className="wb-new" onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" />
            New board
          </button>
        ) : null}
      </header>

      {boards.length === 0 ? (
        <EmptyState
          icon={PenTool}
          title="No boards yet"
          description="Sketch an architecture, a flow or a retro. Start blank or from a template; everything saves as you draw."
          action={
            <button type="button" className="wb-new" onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              Start a board
            </button>
          }
        />
      ) : (
        <ul className="wb-grid" aria-label="Your boards">
          {boards.map((board) => (
            <li key={board.id} className="wb-card">
              <div className="wb-thumb">
                {board.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element -- an inline SVG data URL; next/image adds nothing here
                  <img src={previewSrc(board.preview)} alt="" />
                ) : (
                  <span>{templateFor(board.template).name}</span>
                )}
              </div>
              <div className="wb-card-body">
                <h2>
                  <Link href={`/whiteboard/${board.id}`}>{board.title}</Link>
                </h2>
                <p>
                  {board.ticket ? <TicketId>{board.ticket.ticketId}</TicketId> : null}
                  <span suppressHydrationWarning>Edited {edited(board.updatedAt)}</span>
                </p>
              </div>
              <div className="wb-card-actions">
                <button type="button" onClick={() => setEditing(board)} aria-label={`Rename or link “${board.title}”`} title="Details">
                  <Pencil aria-hidden="true" />
                </button>
                <button type="button" onClick={() => duplicate(board)} aria-label={`Copy “${board.title}”`} title="Make a copy">
                  <Copy aria-hidden="true" />
                </button>
                <button type="button" onClick={() => setDeleting(board)} aria-label={`Delete “${board.title}”`} title="Delete">
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {creating ? <NewBoardDialog open onClose={() => setCreating(false)} tickets={tickets} /> : null}
      <BoardDetailsDialog board={editing} onClose={() => setEditing(null)} tickets={tickets} />
      <ConfirmationDialog
        open={deleting !== null}
        destructive
        title={`Delete “${deleting?.title ?? ""}”?`}
        description="The drawing and its pictures are removed for good."
        confirmLabel="Delete board"
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
