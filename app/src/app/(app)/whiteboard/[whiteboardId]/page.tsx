import "../whiteboard.css";

import { notFound } from "next/navigation";

import type { SavedScene, TicketChoice } from "@/components/whiteboard/types";
import { WhiteboardEditor } from "@/components/whiteboard/whiteboard-editor";
import { requireUserId } from "@/lib/session";
import { getUserSettings } from "@/lib/user-settings";
import { getWhiteboard, listTicketChoices } from "@/lib/whiteboards";

export async function generateMetadata({ params }: { params: Promise<{ whiteboardId: string }> }) {
  const userId = await requireUserId();
  const { whiteboardId } = await params;
  const board = await getWhiteboard(userId, whiteboardId);
  return { title: board?.title ?? "Whiteboard" };
}

export default async function WhiteboardBoardPage({ params }: { params: Promise<{ whiteboardId: string }> }) {
  const userId = await requireUserId();
  const { whiteboardId } = await params;
  const [board, settings] = await Promise.all([getWhiteboard(userId, whiteboardId), getUserSettings(userId)]);
  if (!board) notFound();
  const tickets: TicketChoice[] | null = settings.ticketsEnabled ? await listTicketChoices(userId) : null;

  return (
    <WhiteboardEditor
      board={{ id: board.id, title: board.title, template: board.template, ticket: board.ticket, scene: board.scene as SavedScene | null }}
      tickets={tickets}
    />
  );
}
