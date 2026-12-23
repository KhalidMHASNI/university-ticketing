import { hasLocale } from "next-intl";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { env } from "@/lib/env";
import { fileProblem } from "@/lib/files";
import { isTicketNumber, isUuid } from "@/lib/form";
import { readTokens } from "@/lib/tokens";

// Under /tickets and not under /api, so that proxy.ts refreshes an expired access token first

const HEADERS_MS = 10_000;

/** Hands on a file as it arrives. Whatever is in it, the browser saves it and never opens it as a page of this site. */
export async function GET(request: Request, { params }: RouteContext<"/[locale]/tickets/[number]/files/[id]">) {
  const { locale: requested, number, id } = await params;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  if (!isTicketNumber(number)) return redirect({ href: "/tickets", locale });
  const tokens = await readTokens(request.headers);
  if (!tokens) return redirect({ href: "/", locale });

  let status = 404;
  if (isUuid(id)) {
    const path = `/api/tickets/${number}/attachments/${id}`;
    // For the first answer only: the file itself may take as long as somebody waits for it
    const tooSlow = new AbortController();
    const timer = setTimeout(() => tooSlow.abort(), HEADERS_MS);
    try {
      const response = await fetch(env("API_URL") + path, {
        // Not compressed, so that the length stays right
        headers: { Authorization: `Bearer ${tokens.accessToken}`, "Accept-Encoding": "identity" },
        signal: AbortSignal.any([request.signal, tooSlow.signal]),
      });
      if (response.ok) return new Response(response.body, { headers: downloadHeaders(response.headers) });
      status = response.status;
      console.error(`API GET ${path}: ${status} ${await response.text()}`);
    } catch (error) {
      status = 502;
      console.error(`API GET ${path}:`, error);
    } finally {
      clearTimeout(timer);
    }
  }
  // Back to the ticket, which says it
  return redirect({ href: { pathname: `/tickets/${number}`, query: { file: fileProblem(status) } }, locale });
}

/** The name and the length come from the API, everything else is decided here. */
function downloadHeaders(api: Headers): Headers {
  const disposition = api.get("content-disposition");
  const headers = new Headers({
    "Content-Type": "application/octet-stream",
    "Content-Disposition": disposition?.startsWith("attachment") ? disposition : "attachment",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store",
  });
  const length = api.get("content-length");
  if (length) headers.set("Content-Length", length);
  return headers;
}
