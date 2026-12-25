import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/** For monitoring: whether people can work. Not for a decision to restart this server, which cannot repair the API. */
export async function GET() {
  const isReady = await fetch(`${env("API_URL")}/readyz`, { signal: AbortSignal.timeout(5000) }).then(
    ({ ok }) => ok,
    () => false,
  );
  return new Response(isReady ? "ok" : "the API is not ready", { status: isReady ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
