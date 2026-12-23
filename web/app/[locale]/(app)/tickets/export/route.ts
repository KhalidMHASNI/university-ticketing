import { getLocale, getTranslations } from "next-intl/server";
import type { NextRequest } from "next/server";
import { redirect } from "@/i18n/navigation";
import { env } from "@/lib/env";
import { exportApiPath, parseTicketQuery, ticketsHref } from "@/lib/ticket-query";
import { readTokens } from "@/lib/tokens";

// Under /tickets and not under /api, so that proxy.ts refreshes an expired access token first

/** Hands on the API's CSV as it arrives. The browser never sees the token, nor any header of the API. */
export async function GET(request: NextRequest) {
  const locale = await getLocale();
  const tokens = await readTokens(request.headers);
  if (!tokens) return redirect({ href: "/", locale });
  const query = parseTicketQuery(Object.fromEntries(request.nextUrl.searchParams));
  if (!query) return refuse(400, "invalid");

  let response: Response | undefined;
  try {
    response = await fetch(env("API_URL") + exportApiPath(query), {
      headers: { Authorization: `Bearer ${tokens.accessToken}` },
      // For the whole file, and no longer than somebody waits for it
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(60_000)]),
    });
    // Without the query, which holds what the user searched for
    if (!response.ok) console.error(`API GET /api/tickets/export: ${response.status} ${await response.text()}`);
  } catch (error) {
    console.error("API GET /api/tickets/export:", error);
  }
  if (response?.ok) {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());
    return new Response(response.body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="tickets-${day}.csv"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  if (response?.status === 403) return refuse(403, "forbidden");
  // Back to the list, which says it
  const list = ticketsHref(query);
  return redirect({ href: `${list}${list.includes("?") ? "&" : "?"}export=failed`, locale });
}

/** Only for somebody who typed the address: the button is not shown to requesters. */
async function refuse(status: number, failure: "invalid" | "forbidden") {
  const t = await getTranslations(`failures.${failure}`);
  return new Response(`${t("title")}\n\n${t("text")}\n`, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
