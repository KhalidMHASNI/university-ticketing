import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/[locale]/(app)/tickets/export/route";
import { servicesWith } from "@/app/[locale]/(app)/tickets/toolbar";
import type { Ticket } from "@/lib/api";
import { exportApiPath, extraFilters, forRequester, openedFrom, parseTicketQuery, ticketHref, type TicketQuery, ticketsApiPath, ticketsHref, ticketViews } from "@/lib/ticket-query";

const id = "10000000-0000-4000-8000-000000000001";
const { readTokens } = vi.hoisted(() => ({ readTokens: vi.fn() }));
vi.mock("@/lib/tokens", () => ({ readTokens }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "ar",
  getTranslations: async (namespace: string) => (key: string) => `${namespace}.${key}`,
}));

test("every filter goes from the address to the API and back", () => {
  const params = { q: "wifi & réseau", status: "NEW", priority: "HIGH", category: "NETWORK", serviceId: id, entityId: id, assignee: "none", overdue: "true", sort: "DUE" };
  const query = parseTicketQuery({ ...params, page: "2" })!;
  expect(Object.fromEntries(new URL(ticketsHref(query), "http://x").searchParams)).toEqual({ ...params, page: "2" });
  expect(Object.fromEntries(new URL(ticketsApiPath(query), "http://x").searchParams)).toEqual({ ...params, page: "1" });
  expect(Object.fromEntries(new URL(exportApiPath(query), "http://x").searchParams)).toEqual(params);
});

test("what is typed is trimmed and cut, choices that do not exist are refused", () => {
  expect(parseTicketQuery({ q: "  " })).toEqual({ page: 1 });
  expect(parseTicketQuery({ q: ` ${"x".repeat(150)}` })!.q).toHaveLength(100);
  expect(parseTicketQuery({ sort: "UPDATED", overdue: "", assignee: "" })).toEqual({ page: 1 });
  for (const nonsense of [{ q: ["a", "b"] }, { priority: "x" }, { category: "x" }, { serviceId: "x" }, { assignee: "you" }, { overdue: "false" }, { mine: "1" }, { sort: "x" }]) {
    expect(parseTicketQuery(nonsense)).toBeNull();
  }
});

test("a requester's page does not claim filters that the API ignores", () => {
  const query: TicketQuery = { entityId: id, assignee: "me", mine: true, status: "NEW", page: 1 };
  expect(forRequester(query, true)).toEqual({ mine: true, status: "NEW", page: 1 });
  expect(forRequester(query, false)).toEqual({ entityId: id, assignee: "me", status: "NEW", page: 1 });
});

test("a view replaces what other views set and keeps the other filters", () => {
  const query: TicketQuery = { q: "wifi", assignee: "me", overdue: true, sort: "DUE", page: 4 };
  const views = ticketViews(query, false);
  expect(views.map(({ view, query: target }) => [view, ticketsHref(target)])).toEqual([
    ["all", "/tickets?q=wifi&sort=DUE"],
    ["assignedToMe", "/tickets?q=wifi&assignee=me&sort=DUE"],
    ["unassigned", "/tickets?q=wifi&assignee=none&sort=DUE"],
    ["overdue", "/tickets?q=wifi&overdue=true&sort=DUE"],
  ]);
  expect(views.filter(({ current }) => current).map(({ view }) => view)).toEqual(["assignedToMe"]);
  expect(extraFilters(query, false)).toEqual(["q", "overdue"]);
});

test("the current view is the most specific one", () => {
  const current = (query: Partial<TicketQuery>) => ticketViews({ page: 1, ...query }, true).find((item) => item.current)!.view;
  expect(current({})).toBe("entity");
  expect(current({ status: "WAITING" })).toBe("entity");
  expect(current({ mine: true, status: "NEW" })).toBe("mine");
  expect(current({ mine: true, status: "WAITING" })).toBe("waitingForMe");
  expect(extraFilters({ mine: true, status: "WAITING", page: 1 }, true)).toEqual([]);
  expect(extraFilters({ mine: true, status: "NEW", page: 1 }, true)).toEqual(["status"]);
});

test("the filter by a service that is no longer offered has its name from a ticket that was found", () => {
  const service = (id: string) => ({ id, nameFr: id, nameAr: id, nameEn: id, icon: "OTHER" as const });
  const tickets = [{ service: null }, { service: service("old") }] as Ticket[];
  const ids = (serviceId?: string) => servicesWith([service("new")], tickets, { serviceId, page: 1 }).map(({ id }) => id);
  expect(ids("old")).toEqual(["new", "old"]);
  expect(ids("new")).toEqual(["new"]);
  expect(ids()).toEqual(["new"]);
});

test("a ticket remembers its list and what comes after it", () => {
  const list = parseTicketQuery({ q: "wifi & réseau", assignee: "none", page: "3" })!;
  const read = (href: string) => openedFrom(Object.fromEntries(new URL(href, "http://x").searchParams));
  expect(read(ticketHref(7, list, [9, 4]))).toEqual({ list, rest: [9, 4] });
  expect(ticketHref(7, { page: 1 }, [])).toBe("/tickets/7");
  expect(openedFrom({})).toEqual({ list: { page: 1 }, rest: [] });
  // Whatever somebody put in a link: the ticket is still shown, and nothing leads out of the app
  for (const nonsense of [{ list: "status=x" }, { list: ["a"] }, { then: "9-x" }, { then: "../1" }, { then: Array(20).fill("1").join("-") }]) {
    expect(openedFrom(nonsense)).toEqual({ list: { page: 1 }, rest: [] });
  }
  expect(ticketsHref(openedFrom({ list: "//evil.example?next=//evil.example" }).list)).toBe("/tickets");
});

// ---- The export ----

const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const exported = (search = "") => GET(new NextRequest(`http://localhost:3000/ar/tickets/export${search}`));

beforeEach(() => {
  vi.stubEnv("API_URL", "http://api.test");
  vi.stubGlobal("fetch", fetch);
  readTokens.mockResolvedValue({ accessToken: "secret-token" });
});
afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

test("the export streams the file with the filters, and nothing else of the API's answer", async () => {
  let more!: ReadableStreamDefaultController;
  const body = new ReadableStream({ start: (controller) => void (more = controller) });
  fetch.mockResolvedValue(new Response(body, { headers: { "Set-Cookie": "a=b", "X-Request-Id": "1", "Content-Type": "text/html" } }));
  // Answers before the file is complete
  const response = await exported("?status=NEW&page=3&mine=true");
  more.enqueue(new TextEncoder().encode("\uFEFFnumber\n1\n"));
  more.close();
  expect(await response.text()).toBe("number\n1\n");

  expect(fetch.mock.calls[0]![0]).toBe("http://api.test/api/tickets/export?status=NEW");
  expect(new Headers(fetch.mock.calls[0]![1].headers).get("authorization")).toBe("Bearer secret-token");
  expect(Object.fromEntries(response.headers)).toEqual({
    "cache-control": "no-store",
    "content-disposition": expect.stringMatching(/^attachment; filename="tickets-\d{4}-\d\d-\d\d\.csv"$/),
    "content-type": "text/csv; charset=utf-8",
    "x-content-type-options": "nosniff",
  });
});

test("a requester is refused in words, without the API's answer", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  fetch.mockResolvedValue(Response.json({ detail: "internal words" }, { status: 403 }));
  const response = await exported();
  expect(response.status).toBe(403);
  expect(response.headers.get("content-disposition")).toBeNull();
  expect(await response.text()).toBe("failures.forbidden.title\n\nfailures.forbidden.text\n");
});

test("a failure leads back to the list with its filters", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  fetch.mockResolvedValueOnce(new Response("", { status: 503 }));
  await expect(exported("?q=private")).rejects.toMatchObject({ digest: expect.stringContaining(";/ar/tickets?q=private&export=failed;") });
  expect(log).toHaveBeenCalledWith("API GET /api/tickets/export: 503 ");
  fetch.mockRejectedValueOnce(new TypeError("fetch failed"));
  await expect(exported()).rejects.toMatchObject({ digest: expect.stringContaining(";/ar/tickets?export=failed;") });
});

test("without a session or with nonsense the API is not asked", async () => {
  expect((await exported("?status=x")).status).toBe(400);
  readTokens.mockResolvedValue(null);
  await expect(exported()).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT;.*;\/ar;/) });
  expect(fetch).not.toHaveBeenCalled();
});

test("the filter by main ticket takes a number, and requesters never get it", () => {
  const query = parseTicketQuery({ mainNumber: "7" })!;
  expect(ticketsApiPath(forRequester(query, false))).toBe("/api/tickets?mainNumber=7");
  expect(extraFilters(query, false)).toEqual(["mainNumber"]);
  expect(forRequester(query, true).mainNumber).toBeUndefined();
  for (const mainNumber of ["x", "0", "-1", "7 OR 1"]) expect(parseTicketQuery({ mainNumber })).toBeNull();
});
