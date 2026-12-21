import "./whiteboard.css";

import type { TicketChoice } from "@/components/whiteboard/types";
import { WhiteboardLibrary } from "@/components/whiteboard/whiteboard-library";
import { requireUserId } from "@/lib/session";
import { getUserSettings } from "@/lib/user-settings";
import { listTicketChoices, listWhiteboards } from "@/lib/whiteboards";

export const metadata = { title: "Whiteboard" };

export default async function WhiteboardPage() {
  const userId = await requireUserId();
  const [boards, settings] = await Promise.all([listWhiteboards(userId), getUserSettings(userId)]);
  const tickets: TicketChoice[] | null = settings.ticketsEnabled ? await listTicketChoices(userId) : null;

  return (
    <WhiteboardLibrary
      boards={boards.map((board) => ({ ...board, updatedAt: board.updatedAt.toISOString() }))}
      tickets={tickets}
    />
  );
}
