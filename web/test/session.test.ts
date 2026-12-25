import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import type { Tokens } from "@/lib/tokens";

const COOKIE = "authjs.session-token";
const now = () => Math.floor(Date.now() / 1000);
const tokens = (expiresAt: number): Tokens => ({
  accessToken: "old-access",
  refreshToken: "old-refresh",
  idToken: "old-id",
  expiresAt,
});

let handlers: typeof import("@/auth").handlers;
let lib: typeof import("@/lib/tokens");
let proxy: typeof import("@/proxy").default;

beforeAll(async () => {
  vi.stubEnv("AUTH_SECRET", "test-secret");
  vi.stubEnv("AUTH_URL", "http://localhost:3000");
  vi.stubEnv("AUTH_KEYCLOAK_ID", "web");
  vi.stubEnv("AUTH_KEYCLOAK_SECRET", "client-secret");
  vi.stubEnv("AUTH_KEYCLOAK_ISSUER", "http://keycloak.test/realms/ticketing");
  // Auth.js reads the environment when auth.ts is loaded
  ({ handlers } = await import("@/auth"));
  lib = await import("@/lib/tokens");
  proxy = (await import("@/proxy")).default;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function keycloakAnswers(status: number, body: object) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(body, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const renewed = { access_token: "new-access", refresh_token: "new-refresh", id_token: "new-id", expires_in: 300 };

async function request(url: string, content: Tokens) {
  const cookie = await encode({ token: content, secret: "test-secret", salt: COOKIE });
  return new NextRequest(url, { headers: { cookie: `${COOKIE}=${cookie}` } });
}

test("a valid token is used as it is", async () => {
  const fetch = keycloakAnswers(200, renewed);
  const valid = tokens(now() + 200);
  expect(await lib.refreshIfExpired(valid)).toBe(valid);
  expect(fetch).not.toHaveBeenCalled();
});

test("an expired token is refreshed", async () => {
  const fetch = keycloakAnswers(200, renewed);
  const result = await lib.refreshIfExpired(tokens(now() - 1));
  expect(result).toMatchObject({ accessToken: "new-access", refreshToken: "new-refresh", idToken: "new-id" });
  expect(result!.expiresAt).toBeGreaterThan(now() + 250);
  expect(String(fetch.mock.calls[0]![1]!.body)).toContain("refresh_token=old-refresh");
});

test("a token is refreshed 30 seconds before it expires", () => {
  expect(lib.isExpired(tokens(now() + 25))).toBe(true);
  expect(lib.isExpired(tokens(now() + 35))).toBe(false);
});

test("only a refused refresh token ends the session", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const expired = tokens(now() - 1);
  keycloakAnswers(400, { error: "invalid_grant" });
  expect(await lib.refreshIfExpired(expired)).toBeNull();
  expect(log).not.toHaveBeenCalled();

  for (const [status, error] of [[401, "unauthorized_client"], [400, "invalid_request"], [503, "down"]] as const) {
    keycloakAnswers(status, { error });
    expect(await lib.refreshIfExpired(expired)).toBe(expired);
    expect(log).toHaveBeenLastCalledWith(expect.stringContaining(String(status)));
  }
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
  expect(await lib.refreshIfExpired(expired)).toBe(expired);
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/old-|client-secret/);
});

test("over https the session cookie has the __Secure- prefix", async () => {
  const name = `__Secure-${COOKIE}`;
  const cookie = `${name}=${await encode({ token: tokens(now() + 200), secret: "test-secret", salt: name })}`;
  expect(await lib.readTokens(new Headers({ cookie }))).toBeNull();
  vi.stubEnv("AUTH_URL", "https://tickets.test");
  expect(await lib.readTokens(new Headers({ cookie }))).toMatchObject({ accessToken: "old-access" });
  vi.stubEnv("AUTH_URL", "http://localhost:3000");
});

test("the session the browser can read holds no token", async () => {
  const response = await handlers.GET(await request("http://localhost:3000/api/auth/session", tokens(now() + 200)));
  const session = await response.json();
  expect(Object.keys(session).sort()).toEqual(["expires", "user"]);
  expect(JSON.stringify(session)).not.toMatch(/old-|token/i);
});

test("the proxy hands refreshed tokens to the page and to the browser", async () => {
  keycloakAnswers(200, renewed);
  const incoming = await request("http://localhost:3000/fr/home", tokens(now() - 1));
  const response = await proxy(incoming);
  const forwarded = response.headers.get("x-middleware-request-cookie")!;
  expect(await lib.readTokens(new Headers({ cookie: forwarded }))).toMatchObject({ accessToken: "new-access" });
  const cookie = response.headers.getSetCookie().find((header) => header.startsWith(COOKIE))!;
  expect(cookie).toContain("HttpOnly");
  expect(await lib.readTokens(new Headers({ cookie }))).toMatchObject({ accessToken: "new-access" });
});

test("the proxy signs the user out when the refresh is refused", async () => {
  keycloakAnswers(400, { error: "invalid_grant" });
  const incoming = await request("http://localhost:3000/fr/home", tokens(now() - 1));
  const response = await proxy(incoming);
  const forwarded = response.headers.get("x-middleware-request-cookie")!;
  expect(await lib.readTokens(new Headers({ cookie: forwarded }))).toBeNull();
  expect(response.headers.getSetCookie().join()).toMatch(/authjs\.session-token=;.*Max-Age=0/);
});

test("somebody who opens a ticket signs in first and is then sent to it, and to nothing else", async () => {
  const to = async (path: string, init?: { method: string }) => (await proxy(new NextRequest(`http://localhost:3000${path}`, init))).headers.get("location");
  expect(await to("/ar/tickets/7")).toBe("http://localhost:3000/ar?ticket=7");
  for (const path of ["/ar/tickets/new", "/ar/tickets/7/receipt", "/ar/tickets/07", "/ar/tickets/7%2F..", "/ar/home", "/ar?ticket=7"]) expect(await to(path)).toBeNull();
  // A reply that was typed must not be lost
  expect(await to("/ar/tickets/7", { method: "POST" })).toBeNull();

  keycloakAnswers(400, { error: "invalid_grant" });
  const response = await proxy(await request("http://localhost:3000/fr/tickets/7", tokens(now() - 1)));
  expect(response.headers.get("location")).toBe("http://localhost:3000/fr?ticket=7");
  expect(response.headers.getSetCookie().join()).toMatch(/authjs\.session-token=;.*Max-Age=0/);

  const signedIn = await proxy(await request("http://localhost:3000/fr/tickets/7", tokens(now() + 200)));
  expect(signedIn.headers.get("location")).toBeNull();
});
