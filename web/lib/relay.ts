import "server-only";
import { headers } from "next/headers";
import { api, type Failure } from "./api";
import { readTokens } from "./tokens";

const statuses: Record<Failure, number> = {
  invalid: 400,
  unauthorized: 401,
  forbidden: 403,
  notFound: 404,
  conflict: 409,
  busy: 429,
  unavailable: 503,
};

/**
 * For the few things that the browser asks for by itself. It gets what `select` picks, and never the token.
 * The routes are under /[locale]/ and not under /api/, so that proxy.ts renews an expired token.
 */
export async function relay<T>(path: string, select: (data: T) => unknown): Promise<Response> {
  const answer = { headers: { "Cache-Control": "private, no-store" } };
  // api() would send a page to the sign-in page; a script has to be told
  if (!(await readTokens(await headers()))) return new Response(null, { status: 401, ...answer });
  const result = await api<T>(path);
  if (!result.ok) return new Response(null, { status: statuses[result.failure], ...answer });
  return Response.json(select(result.data), answer);
}
