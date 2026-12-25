import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET as count } from "@/app/[locale]/notifications/count/route";
import { GET as search } from "@/app/[locale]/search/route";
import { contentSecurityPolicy } from "@/lib/csp";

const COOKIE = "authjs.session-token";
const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));

beforeEach(async () => {
  vi.stubEnv("API_URL", "http://api.test");
  vi.stubEnv("AUTH_URL", "http://localhost:3000");
  vi.stubEnv("AUTH_SECRET", "test-secret");
  vi.stubEnv("AUTH_KEYCLOAK_ID", "web");
  vi.stubEnv("AUTH_KEYCLOAK_SECRET", "client-secret");
  vi.stubEnv("AUTH_KEYCLOAK_ISSUER", "http://keycloak.test/realms/ticketing");
  const token = { accessToken: "the-token", refreshToken: "r", idToken: "i", expiresAt: Date.now() / 1000 + 200 };
  request.headers = new Headers({ cookie: `${COOKIE}=${await encode({ token, secret: "test-secret", salt: COOKIE })}` });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const find = (q: string) => search(new NextRequest(`http://localhost:3000/fr/search?${new URLSearchParams({ q })}`));

test("without a session: 401, not the sign-in page", async () => {
  request.headers = new Headers();
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect((await count()).status).toBe(401);
  expect((await find("x")).status).toBe(401);
  expect(fetch).not.toHaveBeenCalled();
});

test("a search gives the browser what it shows, and nothing else", async () => {
  const ticket = { number: 7, subject: "Wifi", status: "NEW", requester: { id: "1", name: "Demandeur A" }, entity: { nameFr: "Établissement A" } };
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ items: Array(20).fill(ticket), totalItems: 20 }));
  vi.stubGlobal("fetch", fetch);
  const response = await find("a&status=NEW");
  expect(fetch.mock.calls[0]![0]).toBe("http://api.test/api/tickets?q=a%26status%3DNEW");
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.json()).toEqual(Array(6).fill({ number: 7, subject: "Wifi", status: "NEW" }));
});

test("a refusal of the API is passed on without its reasons", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async () => Response.json({ detail: "column users.x" }, { status: 500 }));
  const response = await count();
  expect(response.status).toBe(503);
  expect(await response.text()).toBe("");
});

test("every page has its own nonce, which Next finds in the request", async () => {
  const { default: proxy } = await import("@/proxy");
  const policies = await Promise.all(
    [1, 2].map(async () => {
      const response = await proxy(new NextRequest("http://localhost:3000/fr", { headers: { "content-security-policy": "script-src 'nonce-chosen'" } }));
      const policy = response.headers.get("content-security-policy")!;
      expect(response.headers.get("x-middleware-request-content-security-policy")).toBe(policy);
      expect(response.headers.has("strict-transport-security")).toBe(false);
      return policy;
    }),
  );
  expect(policies[0]).not.toBe(policies[1]);
  expect(policies[0]).toMatch(/script-src 'nonce-[\w+/=]{48}' 'strict-dynamic';/);
  expect(policies[0]).not.toMatch(/unsafe|chosen/);

  // A file is sent by a route with a policy of its own, but no other address goes without
  const policyOf = async (path: string) => (await proxy(new NextRequest(`http://localhost:3000${path}`))).headers.has("content-security-policy");
  expect(await policyOf("/fr/tickets/1/files/2")).toBe(false);
  for (const path of ["/fr/tickets/1/files/2/3", "/fr/x/tickets/1/files/2", "/xx/tickets/1/files/2"]) expect(await policyOf(path), path).toBe(true);

  vi.stubEnv("AUTH_URL", "https://tickets.test");
  expect((await proxy(new NextRequest("https://tickets.test/fr"))).headers.get("strict-transport-security")).toBe("max-age=31536000");
  // The forms without JavaScript end at Keycloak
  expect(contentSecurityPolicy("n")).toContain("form-action 'self' http://keycloak.test;");
});
