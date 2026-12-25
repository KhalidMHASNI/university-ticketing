import type { TicketDetail } from "@/lib/api";
import { isTicketNumber } from "@/lib/form";
import { relay } from "@/lib/relay";
import { ticketState } from "@/lib/ticket-state";

export async function GET(_: Request, { params }: RouteContext<"/[locale]/tickets/[number]/state">) {
  const { number } = await params;
  if (!isTicketNumber(number)) return new Response(null, { status: 404 });
  return relay<TicketDetail>(`/api/tickets/${number}`, ticketState);
}
