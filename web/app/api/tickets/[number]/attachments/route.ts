import { env } from "@/lib/env";
import { fileProblem, MAX_MEGABYTES } from "@/lib/files";
import { isTicketNumber } from "@/lib/form";
import { readTokens, refreshIfExpired } from "@/lib/tokens";

// Under /api, where proxy.ts does not run: it would keep the whole body in memory and cut it at 10 MB.
// So the two things it or a server action would do are done here: refresh the token, refuse other sites.

// The file, and some room for the other parts of the form
const MAX_BODY = (MAX_MEGABYTES + 1) * 1024 * 1024;

/** Hands one file on to the API as it arrives. A form sent without JavaScript goes back to its ticket. */
export async function POST(request: Request, { params }: RouteContext<"/api/tickets/[number]/attachments">) {
  const { number } = await params;
  if (!isTicketNumber(number)) return new Response(null, { status: 404 });
  if (!isSameOrigin(request.headers)) return new Response(null, { status: 403 });
  const status = await forward(request, number);
  if (!request.headers.get("accept")?.includes("text/html")) return new Response(null, { status });
  // The rest of the query is the list that the ticket was opened from
  const query = new URL(request.url).searchParams;
  query.delete("missing");
  query.set("file", status === 204 ? "added" : fileProblem(status));
  // proxy.ts adds the language
  return new Response(null, { status: 303, headers: { Location: `/tickets/${number}?${query}` } });
}

/** The session cookie comes with a form of another site of the same domain too. */
function isSameOrigin(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  // Browsers leave it out over plain HTTP, but always send the origin of a POST
  return site ? site === "same-origin" : headers.get("origin") === new URL(env("AUTH_URL")).origin;
}

async function forward(request: Request, number: string): Promise<number> {
  const type = request.headers.get("content-type");
  if (!request.body || !type?.startsWith("multipart/form-data")) return 400;
  if (Number(request.headers.get("content-length")) > MAX_BODY) return 413;
  const session = await readTokens(request.headers);
  // Not saved in the cookie: the next page does that
  const tokens = session && (await refreshIfExpired(session));
  if (!tokens) return 401;

  const path = `/api/tickets/${number}/attachments`;
  try {
    const response = await fetch(env("API_URL") + path, {
      method: "POST",
      body: request.body,
      headers: { Authorization: `Bearer ${tokens.accessToken}`, "Content-Type": type },
      // Long enough for 10 MB over a slow line, and no longer than somebody waits for it
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(300_000)]),
      duplex: "half",
    } as RequestInit);
    if (response.ok) {
      await response.body?.cancel();
      return 204;
    }
    console.error(`API POST ${path}: ${response.status} ${await response.text()}`);
    return fileProblem(response.status) === "unavailable" ? 502 : response.status;
  } catch (error) {
    console.error(`API POST ${path}:`, error);
    return 502;
  }
}
