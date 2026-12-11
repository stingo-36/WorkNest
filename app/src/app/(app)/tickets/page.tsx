import { redirect } from "next/navigation";

import { listTickets } from "@/actions/tickets";
import { TicketBoard } from "@/components/tickets/ticket-board";
import { requireUserId } from "@/lib/session";
import { getUserSettings } from "@/lib/user-settings";
import { listDaysOff } from "@/lib/worklogs";

export const metadata = { title: "Tickets" };

export default async function TicketsPage() {
  // Tickets switched off in Profile: the section doesn't exist for this user.
  const { ticketsEnabled } = await getUserSettings(await requireUserId());
  if (!ticketsEnabled) redirect("/work-logs");

  const [result, daysOff] = await Promise.all([
    listTickets({ take: 200 }),
    requireUserId().then(listDaysOff),
  ]);

  return (
    <TicketBoard
      daysOff={daysOff}
      initialTickets={
        result.ok
          ? result.data.items.map((ticket) => ({
              id: ticket.id,
              ticketId: ticket.ticketId,
              title: ticket.title,
              projectName: ticket.projectName,
              status: ticket.status,
              createdAt: ticket.createdAt.toISOString(),
              lastUpdate: ticket.lastUpdate,
            }))
          : []
      }
      loadError={result.ok ? undefined : result.error.message}
    />
  );
}
