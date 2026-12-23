import type { NextRequest } from "next/server";
import type { TicketPage } from "@/lib/api";
import type { TicketHit } from "@/lib/palette";
import { relay } from "@/lib/relay";

/** For the command palette. */
export function GET(request: NextRequest) {
  // 100 characters: what the API accepts
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (!q) return Response.json([]);
  return relay<TicketPage>(`/api/tickets?${new URLSearchParams({ q })}`, ({ items }) =>
    items.slice(0, 6).map(({ number, subject, status }): TicketHit => ({ number, subject, status })),
  );
}
