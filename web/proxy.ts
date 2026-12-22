import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { handlers } from "./auth";
import { routing } from "./i18n/routing";
import { isExpired, readTokens } from "./lib/tokens";

const localize = createMiddleware(routing);

// Pages cannot set cookies, so an expired access token is refreshed here, before they render.
export default async function proxy(request: NextRequest) {
  const tokens = await readTokens(request.headers);
  if (!tokens || !isExpired(tokens)) return localize(request);

  const session = await handlers.GET(
    new NextRequest(new URL("/api/auth/session", request.url), {
      headers: { cookie: request.headers.get("cookie") ?? "" },
    }),
  );
  // For the page about to render. An empty value means signed out.
  for (const { name, value } of new NextResponse(null, { headers: session.headers }).cookies.getAll()) {
    request.cookies.set(name, value ?? "");
  }
  const response = localize(request);
  // For the browser. Copied as they are: NextResponse's cookie parser drops Max-Age=0.
  for (const cookie of session.headers.getSetCookie()) response.headers.append("set-cookie", cookie);
  return response;
}

export const config = { matcher: "/((?!api/|healthz$|_next/|icon\\.svg$).*)" };
