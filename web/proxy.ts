import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { handlers } from "./auth";
import { routing } from "./i18n/routing";
import { contentSecurityPolicy } from "./lib/csp";
import { env } from "./lib/env";
import { isExpired, readTokens } from "./lib/tokens";

const localize = createMiddleware(routing);
const download = new RegExp(`^/(${routing.locales.join("|")})/tickets/[^/]+/files/[^/]+$`);
const ticketPage = new RegExp(`^/(${routing.locales.join("|")})/tickets/([1-9]\\d{0,14})$`);

export default async function proxy(request: NextRequest) {
  const policy = contentSecurityPolicy(btoa(crypto.randomUUID()));
  // Next takes the nonce for its scripts from here
  request.headers.set("content-security-policy", policy);
  const response = await withFreshTokens(request);
  // What is set here replaces what a route says, and a download has a stricter policy of its own
  if (!download.test(request.nextUrl.pathname)) response.headers.set("content-security-policy", policy);
  // The other headers do not depend on the environment: next.config.ts
  if (env("AUTH_URL").startsWith("https://")) response.headers.set("strict-transport-security", "max-age=31536000");
  return response;
}

/** Somebody who opens a ticket before signing in gets to it afterwards. A form is left alone: its text would be lost. */
function toSignIn(request: NextRequest): NextResponse | null {
  const [, locale, number] = ticketPage.exec(request.nextUrl.pathname) ?? [];
  return number && request.method === "GET" ? NextResponse.redirect(new URL(`/${locale}?ticket=${number}`, request.url)) : null;
}

// Pages cannot set cookies, so an expired access token is refreshed here, before they render.
async function withFreshTokens(request: NextRequest): Promise<NextResponse> {
  const tokens = await readTokens(request.headers);
  if (!tokens) return toSignIn(request) ?? localize(request);
  if (!isExpired(tokens)) return localize(request);

  const session = await handlers.GET(
    new NextRequest(new URL("/api/auth/session", request.url), {
      headers: { cookie: request.headers.get("cookie") ?? "" },
    }),
  );
  // For the page about to render. An empty value means signed out.
  for (const { name, value } of new NextResponse(null, { headers: session.headers }).cookies.getAll()) {
    request.cookies.set(name, value ?? "");
  }
  const response = ((await readTokens(request.headers)) ? null : toSignIn(request)) ?? localize(request);
  // For the browser. Copied as they are: NextResponse's cookie parser drops Max-Age=0.
  for (const cookie of session.headers.getSetCookie()) response.headers.append("set-cookie", cookie);
  return response;
}

export const config = { matcher: "/((?!api/|healthz$|_next/|icon\\.svg$).*)" };
