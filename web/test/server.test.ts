import { encode } from "next-auth/jwt";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, getRole } from "@/lib/api";
import { missingEnv } from "@/lib/env";
import messages from "@/messages/fr.json";

const COOKIE = "authjs.session-token";
const request = vi.hoisted(() => ({ headers: new Headers(), setCookie: vi.fn() }));

vi.mock("next/headers", () => ({
  headers: async () => request.headers,
  cookies: async () => ({ set: request.setCookie }),
}));
vi.mock("next-intl/server", () => ({ getLocale: async () => "ar" }));

const variables = {
  API_URL: "http://api.test",
  AUTH_URL: "http://localhost:3000",
  AUTH_SECRET: "test-secret",
  AUTH_KEYCLOAK_ID: "web",
  AUTH_KEYCLOAK_SECRET: "client-secret",
  AUTH_KEYCLOAK_ISSUER: "http://keycloak.test/realms/ticketing",
};

beforeEach(async () => {
  for (const [name, value] of Object.entries(variables)) vi.stubEnv(name, value);
  const token = { accessToken: "access", refreshToken: "refresh", idToken: "id", expiresAt: Date.now() / 1000 + 200 };
  const cookie = await encode({ token, secret: variables.AUTH_SECRET, salt: COOKIE });
  request.headers = new Headers({ cookie: `${COOKIE}=${cookie}` });
});

afterEach(() => vi.unstubAllGlobals());

test("missing variables are named", () => {
  expect(missingEnv()).toEqual([]);
  vi.stubEnv("API_URL", "");
  vi.stubEnv("AUTH_SECRET", undefined);
  expect(missingEnv()).toEqual(["API_URL", "AUTH_SECRET"]);
});

test("without a session the API is not called and the user goes to the sign-in page", async () => {
  request.headers = new Headers();
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(api("/api/me")).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT;.*;\/ar;/) });
  request.headers = new Headers({ "x-asked": "/ar/tickets/7?missing=1" });
  await expect(api("/api/me")).rejects.toMatchObject({ digest: expect.stringContaining(";/ar?next=%2Ftickets%2F7%3Fmissing%3D1;") });
  // What the user typed must survive, so a write says it instead of leaving the page
  expect(await api("/api/tickets", { method: "POST", body: {} })).toEqual({ ok: false, failure: "unauthorized" });
  expect(fetch).not.toHaveBeenCalled();
});

test("the role is the highest one in the token, and nobody has one without a session", async () => {
  const signedInWith = async (realm_access: unknown) => {
    const accessToken = `x.${Buffer.from(JSON.stringify({ name: "Élève", realm_access })).toString("base64url")}.x`;
    const token = { accessToken, refreshToken: "refresh", idToken: "id", expiresAt: Date.now() / 1000 + 200 };
    request.headers = new Headers({ cookie: `${COOKIE}=${await encode({ token, secret: variables.AUTH_SECRET, salt: COOKIE })}` });
    return getRole();
  };
  expect(await signedInWith({ roles: ["admin", "requester", "agent", "offline_access"] })).toBe("ADMIN");
  expect(await signedInWith({ roles: ["requester"] })).toBe("REQUESTER");
  for (const none of [{ roles: ["offline_access"] }, {}, undefined]) expect(await signedInWith(none)).toBeUndefined();
  request.headers = new Headers();
  expect(await getRole()).toBeUndefined();
});

test("a 401 from the API asks the user to sign in again", async () => {
  const log = vi.spyOn(console, "error").mockImplementationOnce(() => {});
  vi.stubGlobal("fetch", async () => Response.json({ status: 401 }, { status: 401 }));
  const result = await api("/api/tickets?q=private+words");
  expect(log).toHaveBeenCalledWith('API GET /api/tickets: 401 {"status":401}');
  expect(result).toEqual({ ok: false, failure: "unauthorized" });
  expect(messages.failures.unauthorized.text).toMatch(/^Reconnectez-vous/);
});

test("too many requests are not taken for an outage", async () => {
  vi.spyOn(console, "error").mockImplementationOnce(() => {});
  vi.stubGlobal("fetch", async () => new Response("", { status: 429 }));
  expect(await api("/api/tickets", { method: "POST", body: {} })).toEqual({ ok: false, failure: "busy" });
});

test("sign-out deletes the session cookie, then ends the Keycloak session", async () => {
  // Auth.js reads the environment when auth.ts is loaded
  const { signOutEverywhere } = await import("@/app/actions");
  await expect(signOutEverywhere()).rejects.toMatchObject({
    digest: expect.stringContaining("http://keycloak.test/realms/ticketing/protocol/openid-connect/logout?id_token_hint=id&"),
  });
  expect(request.setCookie).toHaveBeenCalledWith(COOKIE, "", expect.objectContaining({ maxAge: 0 }));
});

test("the API learns the language of a page, for emails, and nothing about it from other calls", async () => {
  const fetch = vi.fn(async (...call: [string, { headers: Record<string, string> }]) => Response.json({ calls: call.length }));
  vi.stubGlobal("fetch", fetch);
  await api("/api/me");
  await api("/api/notifications/unread-count");
  expect(fetch.mock.calls.map(([, { headers }]) => headers["Accept-Language"])).toEqual(["ar", undefined]);
});
