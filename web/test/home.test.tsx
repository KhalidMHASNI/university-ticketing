import { createTranslator, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import HomePage from "@/app/[locale]/(app)/home/page";
import StatsPage from "@/app/[locale]/(app)/stats/page";
import type { Entity, Status, Ticket, User } from "@/lib/api";
import { statusValues } from "@/lib/api-schema";
import type { Stats } from "@/lib/stats";
import messages from "@/messages/en.json";

const { api, page } = vi.hoisted(() => ({ api: vi.fn<(path: string) => Promise<unknown>>(), page: {} as { me: unknown; answer?: Promise<void> } }));

vi.mock("@/lib/api", () => ({ api, getMe: async () => (await page.answer, { ok: true, data: page.me }), getRole: async () => (page.me as User).role }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async (namespace?: "statistics") => createTranslator({ locale: "en", messages, namespace }),
}));

afterEach(() => vi.resetAllMocks());

const entity: Entity = { id: "e", nameFr: "Droit", nameAr: "الحقوق", nameEn: "Law" };
const user = (role: User["role"], entity: Entity | null = null): User => ({ id: role, name: "Imane", email: null, role, entity });

function ticket(number: number, status: Status, dueAt = "2026-12-24T10:00:00Z"): Ticket {
  const at = "2026-12-01T10:00:00Z";
  return {
    number, status, dueAt, entity, service: null, version: 0, category: "OTHER", priority: "LOW", subject: `Ticket ${number}`,
    requester: { id: "r", name: "Salma" }, assignee: null, createdAt: at, updatedAt: at, neededOn: null, neededBeforeDue: false, overdue: false, resolvedAt: null, widerProblem: false, journey: [],
  };
}

function stats(open: number): Stats {
  return {
    open, unassigned: 0, waiting: 0, overdue: 0, created: 0, resolved: 0, averageResolutionHours: null, resolvedInTimePercent: null,
    averageRating: null, byStatus: statusValues.map((key) => ({ key, count: key === "NEW" ? open : 0 })), byPriority: [], byCategory: [],
    previous: { from: "2026-11-23", to: "2026-12-22", created: 0, resolved: 0, averageResolutionHours: null, resolvedInTimePercent: null, averageRating: null }, byService: [],
    byEntity: [], perDay: [{ date: "2026-12-23", created: 0, resolved: 0 }],
  };
}

/** The answers by the start of the path; the longest one wins. What is not listed is out of order. */
function answer(answers: Record<string, unknown>) {
  api.mockImplementation(async (path) => {
    const key = Object.keys(answers).filter((start) => path.startsWith(start)).sort((a, b) => b.length - a.length)[0];
    return key === undefined ? { ok: false, failure: "unavailable" } : { ok: true, data: answers[key] };
  });
}

const tickets = (...items: Ticket[]) => ({ items, page: 0, totalPages: 1, totalItems: items.length });

async function render(me: User, element: () => Promise<React.ReactNode> = HomePage) {
  page.me = me;
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      {await element()}
    </NextIntlClientProvider>,
  );
  return { html, calls: api.mock.calls.map(([path]) => path) };
}

test("an agent sees figures that lead to the very list they were counted from", async () => {
  answer({ "/api/tickets": tickets(), "/api/tickets?status=NEW&assignee=none": { ...tickets(), totalItems: 37 }, "/api/stats": { ...stats(3), overdue: 41 } });
  const { html, calls } = await render(user("AGENT"));
  const counted = ["status=NEW&assignee=none&sort=PRIORITY", "status=IN_PROGRESS&assignee=me&sort=DUE"];
  expect(calls).toEqual(expect.arrayContaining(counted.map((query) => `/api/tickets?${query}`)));
  for (const query of [...counted, "overdue=true&sort=DUE", "status=WAITING"]) {
    expect(html).toContain(`href="/en/tickets?${query.replaceAll("&", "&amp;")}"`);
  }
  expect(html).toContain(">37<");
  expect(html).toContain(">41<");
  expect(calls.filter((path) => /users|entities|articles/.test(path))).toEqual([]);
  expect(html).not.toContain("/tickets/new");
});

test("the lists are asked for without waiting for the person", async () => {
  answer({});
  const { promise, resolve } = Promise.withResolvers<void>();
  page.answer = promise;
  const pending = render(user("AGENT"));
  await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(6));
  resolve();
  await pending;
});

test("the next due tickets come first, whatever their status", async () => {
  answer({
    "/api/tickets": tickets(),
    "/api/tickets?status=NEW&sort=DUE": tickets(ticket(1, "NEW", "2026-12-25T10:00:00Z")),
    "/api/tickets?status=IN_PROGRESS&sort=DUE": tickets(ticket(2, "IN_PROGRESS", "2026-12-24T10:00:00Z")),
    "/api/stats": stats(2),
  });
  const { html } = await render(user("AGENT"));
  expect(html.indexOf("Ticket 2")).toBeGreaterThan(0);
  expect(html.indexOf("Ticket 2")).toBeLessThan(html.indexOf("Ticket 1"));
});

test("what is needed before it is due has a place of its own, only when there is some", async () => {
  const needed = "/api/tickets?neededBeforeDue=true&sort=NEEDED";
  answer({ "/api/tickets": tickets(), "/api/stats": stats(2) });
  expect((await render(user("AGENT"))).html).not.toContain(messages.dashboard.needed.title);

  answer({ "/api/tickets": tickets(), [needed]: { ...tickets(...[1, 2, 3, 4, 5, 6, 7].map((n) => ({ ...ticket(n, "NEW"), neededOn: "2026-12-24", neededBeforeDue: true }))), totalItems: 23 }, "/api/stats": stats(2) });
  const { html, calls } = await render(user("AGENT"));
  expect(calls).toContain(needed);
  expect(html).toContain(messages.dashboard.needed.title);
  expect(html).toContain("Ticket 6");
  expect(html).not.toContain("Ticket 7");
  expect(html).toContain("See all 23 tickets");
  expect(html).toContain('href="/en/tickets?neededBeforeDue=true&amp;sort=NEEDED"');
});

test("a part that fails leaves the others", async () => {
  answer({ "/api/stats": { ...stats(1), waiting: 1 } });
  const { html } = await render(user("AGENT"));
  expect(html).toContain(messages.dashboard.attention.unavailable);
  expect(html).toContain(messages.failures.unavailable.title);
  expect(html).toContain(messages.dashboard.attention.waiting.text);
  expect(html).toContain(messages.statistics.flow.empty);
});

test("a new admin is told what to do first, and later only who is waiting", async () => {
  const none = { entities: false, people: false, calendar: false, timeLimits: false, article: false, unattached: 0 };
  const words = messages.dashboard;
  const ticks = (html: string) => html.split(`>${words.setup.done}<`).length - 1;
  answer({ "/api/tickets": tickets(), "/api/setup": none, "/api/stats": stats(0) });
  let { html } = await render(user("ADMIN"));
  expect(html).toContain(words.setup.title);
  expect(ticks(html)).toBe(0);
  expect(html).not.toContain(words.attention.overdue.label);

  // Tickets can come in, but the due dates still follow the calendar of the example
  const people = { ...none, entities: true, people: true, unattached: 2 };
  answer({ "/api/tickets": tickets(), "/api/setup": people, "/api/stats": stats(1) });
  ({ html } = await render(user("ADMIN")));
  expect(html).toContain(words.setup.calendar.title);
  expect(ticks(html)).toBe(2);
  expect(html).toContain(words.attention.overdue.label);

  answer({ "/api/tickets": tickets(), "/api/setup": { ...people, calendar: true }, "/api/stats": stats(1) });
  ({ html } = await render(user("ADMIN")));
  expect(html).not.toContain(words.setup.title);
  expect(html).toContain("2 people are waiting");
  expect(html).toContain(words.attention.overdue.label);
});

test("a requester sees their own tickets, those that wait for them first, and no figures of the unit", async () => {
  answer({
    "/api/tickets?mine=true&status=WAITING": tickets(ticket(1, "WAITING")),
    "/api/tickets?mine=true&status=NEW": tickets(ticket(2, "NEW")),
    "/api/tickets?mine=true&status=IN_PROGRESS": tickets(),
    "/api/articles": [{ id: "a", category: "OTHER", titleFr: "f", titleAr: "ع", titleEn: "Reset a password", bodyFr: "", bodyAr: "", bodyEn: "", published: true }],
  });
  const { html, calls } = await render(user("REQUESTER", entity));
  expect(html).toContain("1 ticket is waiting for your answer");
  expect(html.indexOf("Ticket 1")).toBeLessThan(html.indexOf("Ticket 2"));
  expect(html).toContain("Reset a password");
  expect(html).toContain("Law");
  expect(html.split('href="/en/tickets/new"')).toHaveLength(2);
  expect(calls.every((path) => path === "/api/articles" || path.startsWith("/api/tickets?mine=true"))).toBe(true);
});

test("a requester without an entity is told why and cannot open a ticket", async () => {
  answer({ "/api/articles": [], "/api/tickets": tickets() });
  const { html } = await render(user("REQUESTER"));
  expect(html).toContain(messages.home.noEntityTitle);
  expect(html).not.toContain("/tickets/new");
  expect(html).not.toContain(messages.dashboard.requester.open);
});

test("the statistics are for the unit, and what cannot be measured is not shown as zero", async () => {
  const open = () => StatsPage({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({ days: "7" }) });
  answer({ "/api/stats?days=7": stats(4) });
  await expect(render(user("REQUESTER", entity), open)).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  expect(api).not.toHaveBeenCalled();
  const { html } = await render(user("AGENT"), open);
  expect(html).toContain(messages.statistics.rating.none);
  expect(html).not.toContain(">0%<");
  expect(html).toContain(messages.statistics.flow.empty);

  answer({ "/api/stats?days=7": { ...stats(4), averageRating: 4.23, resolvedInTimePercent: 99.6, averageResolutionHours: 84 } });
  const measured = (await render(user("AGENT"), open)).html;
  for (const value of [">4.2<", ">99%<", ">3.5 days<"]) expect(measured).toContain(value);
  expect(measured).not.toContain(messages.statistics.rating.none);
});
