import { encode } from "next-auth/jwt";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET } from "@/app/[locale]/(app)/tickets/[number]/files/[id]/route";
import { POST } from "@/app/api/tickets/[number]/attachments/route";

const COOKIE = "authjs.session-token";
const ORIGIN = "http://localhost:3000";
const id = "10000000-0000-4000-8000-000000000001";
const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
let session: string;

const cookieFor = async (expiresIn: number) => {
  const token = { accessToken: "access", refreshToken: "refresh", idToken: "id", expiresAt: Date.now() / 1000 + expiresIn };
  return `${COOKIE}=${await encode({ token, secret: "test-secret", salt: COOKIE })}`;
};

beforeEach(async () => {
  const variables = { API_URL: "http://api.test", AUTH_URL: ORIGIN, AUTH_SECRET: "test-secret", AUTH_KEYCLOAK_ID: "web", AUTH_KEYCLOAK_SECRET: "x", AUTH_KEYCLOAK_ISSUER: "http://keycloak.test" };
  for (const [name, value] of Object.entries(variables)) vi.stubEnv(name, value);
  vi.stubGlobal("fetch", fetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
  session = await cookieFor(200);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const sameSite = { "sec-fetch-site": "same-origin" };

function upload(headers: Record<string, string>, { number = "7", query = "", body = "--x--" as BodyInit } = {}) {
  const request = new Request(`${ORIGIN}/api/tickets/${number}/attachments${query}`, {
    method: "POST",
    body,
    headers: { cookie: session, "content-type": "multipart/form-data; boundary=x", ...headers },
    duplex: "half",
  } as RequestInit);
  return POST(request, { params: Promise.resolve({ number }) });
}

test("an upload from another site never reaches the API", async () => {
  for (const headers of [
    {},
    { origin: "http://evil.test" },
    { origin: "null" },
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site", origin: ORIGIN },
    { "sec-fetch-site": "none" },
  ]) {
    expect((await upload(headers as Record<string, string>)).status).toBe(403);
  }
  expect(fetch).not.toHaveBeenCalled();
});

test("an upload goes on as it arrives, with the token and nothing else of the browser", async () => {
  fetch.mockImplementation(async (_url, init) => {
    expect(init.body).toBeInstanceOf(ReadableStream);
    expect(await new Response(init.body).text()).toBe("--x--");
    return Response.json({ number: 7 });
  });
  // Without Sec-Fetch-Site: plain HTTP
  expect((await upload({ origin: ORIGIN })).status).toBe(204);
  const [url, init] = fetch.mock.lastCall!;
  expect(url).toBe("http://api.test/api/tickets/7/attachments");
  expect(init.headers).toEqual({ Authorization: "Bearer access", "Content-Type": "multipart/form-data; boundary=x" });
});

test("what is wrong with an upload is told apart", async () => {
  expect((await upload({ ...sameSite, "content-length": String(20 * 1024 * 1024) })).status).toBe(413);
  expect((await upload({ ...sameSite, "content-type": "text/plain" })).status).toBe(400);
  expect((await upload(sameSite, { number: "7%2F..%2F8" })).status).toBe(404);
  expect((await upload({ ...sameSite, cookie: "" })).status).toBe(401);
  expect(fetch).not.toHaveBeenCalled();
  for (const [api, web] of [[409, 409], [413, 413], [415, 415], [429, 429], [500, 502], [503, 502]] as const) {
    fetch.mockResolvedValueOnce(new Response("{}", { status: api }));
    expect((await upload(sameSite)).status).toBe(web);
  }
  fetch.mockRejectedValueOnce(new TypeError("fetch failed"));
  expect((await upload(sameSite)).status).toBe(502);
});

test("an expired token is renewed for the upload, as proxy.ts does not run there", async () => {
  session = await cookieFor(-1);
  fetch.mockResolvedValueOnce(Response.json({ access_token: "fresh", expires_in: 300 }));
  fetch.mockResolvedValueOnce(Response.json({}));
  expect((await upload(sameSite)).status).toBe(204);
  expect(fetch.mock.lastCall![1].headers).toMatchObject({ Authorization: "Bearer fresh" });
  fetch.mockResolvedValueOnce(Response.json({ error: "invalid_grant" }, { status: 400 }));
  expect((await upload(sameSite)).status).toBe(401);
});

test("a form sent without JavaScript goes back to its ticket with the outcome", async () => {
  const headers = { ...sameSite, accept: "text/html,*/*;q=0.8" };
  fetch.mockResolvedValueOnce(Response.json({}));
  const added = await upload(headers);
  expect([added.status, added.headers.get("location")]).toEqual([303, "/tickets/7?file=added"]);
  fetch.mockResolvedValueOnce(new Response("{}", { status: 415 }));
  expect((await upload(headers)).headers.get("location")).toBe("/tickets/7?file=type");
  // The list it was opened from comes along, an older outcome does not
  fetch.mockResolvedValueOnce(Response.json({}));
  expect((await upload(headers, { query: "?list=status%3DNEW&then=9&file=type&missing=2" })).headers.get("location")).toBe("/tickets/7?list=status%3DNEW&then=9&file=added");
});

const download = (file = id) =>
  GET(new Request(`${ORIGIN}/fr/tickets/7/files/${file}`, { headers: { cookie: session } }), {
    params: Promise.resolve({ locale: "fr", number: "7", id: file }),
  });

test("a download is always saved, never shown, whatever the API says about it", async () => {
  fetch.mockResolvedValueOnce(
    new Response("<script>", {
      headers: { "content-type": "text/html", "content-length": "8", "content-disposition": 'attachment; filename="a.html"', "set-cookie": "a=b", "x-request-id": "1" },
    }),
  );
  const response = await download();
  expect(Object.fromEntries(response.headers)).toEqual({
    "content-type": "application/octet-stream",
    "content-length": "8",
    "content-disposition": 'attachment; filename="a.html"',
    "content-security-policy": "default-src 'none'; sandbox",
    "x-content-type-options": "nosniff",
    "cache-control": "private, no-store",
  });
  expect(await response.text()).toBe("<script>");
  expect(fetch.mock.lastCall![0]).toBe(`http://api.test/api/tickets/7/attachments/${id}`);

  fetch.mockResolvedValueOnce(new Response("x", { headers: { "content-disposition": "inline" } }));
  expect((await download()).headers.get("content-disposition")).toBe("attachment");
});

test("a download starts before the API has sent the whole file", async () => {
  const endless = new ReadableStream({ start: (controller) => controller.enqueue(new TextEncoder().encode("first")) });
  fetch.mockResolvedValueOnce(new Response(endless));
  const reader = (await download()).body!.getReader();
  expect(new TextDecoder().decode((await reader.read()).value)).toBe("first");
});

test("a download that fails leads back to the ticket", async () => {
  fetch.mockResolvedValueOnce(new Response("{}", { status: 404 }));
  await expect(download()).rejects.toMatchObject({ digest: expect.stringContaining(";/fr/tickets/7?file=notFound;") });
  await expect(download("..")).rejects.toMatchObject({ digest: expect.stringContaining("file=notFound") });
  expect(fetch).toHaveBeenCalledTimes(1);
  session = "";
  await expect(download()).rejects.toMatchObject({ digest: expect.stringContaining(";/fr;") });
});
