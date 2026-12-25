import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { openTicket, setNeededDay } from "@/app/[locale]/(app)/tickets/actions";
import { HistoryList } from "@/components/history-list";
import { Due } from "@/components/ui/due";
import type { Write } from "@/lib/api";
import { emptyForm } from "@/lib/form";
import { canBeNeeded, daysFromNow, neededDays } from "@/lib/needed";
import { parseTicketQuery, ticketsApiPath } from "@/lib/ticket-query";
import messages from "@/messages/en.json";

const { api } = vi.hoisted(() => ({ api: vi.fn<(path: string, init: Write) => Promise<unknown>>() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "en", getTranslations: async (namespace: string) => (key: string) => `${namespace}.${key}` }));

const now = "2026-12-25T23:30:00Z";
beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse(now) });
  api.mockResolvedValue({ ok: true, data: { number: 7 } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};
const html = (children: React.ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      {children}
    </NextIntlClientProvider>,
  ).replace(/[\u2068\u2069]/g, "");

test("the days go from today in Morocco to a year from now", () => {
  expect(neededDays()).toEqual({ min: "2026-12-25", max: "2027-12-25" });
  // One hour ahead of UTC until September 2026
  expect(neededDays(Date.parse("2026-07-01T23:30:00Z")).min).toBe("2026-07-02");
  expect(["2026-12-25", "2027-12-25"].every(canBeNeeded)).toBe(true);
  expect(["2026-12-24", "2027-12-26", "2027-02-30", "2027-2-3", "tomorrow", ""].some(canBeNeeded)).toBe(false);
});

test("a day is as far as the calendar says, not the hours", () => {
  // Half an hour later it is tomorrow
  expect(["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-28"].map((day) => daysFromNow(day, "en"))).toEqual(["yesterday", "today", "tomorrow", "in 3 days"]);
  expect(daysFromNow("2026-12-26", "fr")).toBe("demain");
});

test("a new ticket takes the day along, and an impossible one is said at its field", async () => {
  const fields = { category: "OTHER", priority: "LOW", subject: "s", description: "d" };
  await openTicket(emptyForm, form({ ...fields, neededOn: "2027-02-01" }));
  await openTicket(emptyForm, form({ ...fields, neededOn: "" }));
  expect(api.mock.calls.map(([, init]) => init.body)).toMatchObject([{ neededOn: "2027-02-01" }, { neededOn: null }]);
  api.mockClear();
  expect(await openTicket(emptyForm, form({ ...fields, neededOn: "2026-12-24" }))).toMatchObject({ errors: { neededOn: { text: "needed.invalid" } }, values: { subject: "s", neededOn: "2026-12-24" } });
  expect(api).not.toHaveBeenCalled();
});

test("an agent changes the day or takes it away, never by a missing field", async () => {
  await setNeededDay(7, emptyForm, form({ neededOn: "2027-02-01", version: "3" }));
  await setNeededDay(7, emptyForm, form({ neededOn: "", version: "3" }));
  expect(api.mock.calls).toEqual(["2027-02-01", null].map((neededOn) => ["/api/tickets/7/needed-on", { method: "PUT", body: { neededOn, version: 3 } }]));
  expect(await setNeededDay(7, emptyForm, form({}))).toMatchObject({ failure: "invalid" });
  api.mockResolvedValue({ ok: false, failure: "invalid" });
  const refused = await setNeededDay(7, emptyForm, form({ neededOn: "2020-01-01" }));
  expect(refused).toMatchObject({ errors: { neededOn: { text: "needed.invalid" } }, values: { neededOn: "2020-01-01" } });
  expect(refused.failure).toBeUndefined();
  expect(await setNeededDay(7, emptyForm, form({ neededOn: "2027-02-01" }))).toMatchObject({ errors: { neededOn: { text: "needed.overdue" } } });
});

test("the due date says that the ticket is needed earlier, and only then", () => {
  const ticket = { createdAt: now, dueAt: "2026-12-29T16:30:00Z", neededOn: "2026-12-26", neededBeforeDue: true, overdue: false, resolvedAt: null, status: "NEW" as const };
  expect(html(<Due ticket={ticket} />)).toContain("Needed tomorrow");
  expect(html(<Due ticket={{ ...ticket, neededBeforeDue: false }} />)).not.toContain("Needed");
});

test("the history tells what became of the day", () => {
  const entry = { id: 1, type: "NEEDED_ON" as const, actor: { id: "a", name: "Agent A" }, at: now };
  const text = html(
    <HistoryList
      history={[
        { ...entry, from: null, to: "2027-02-01" },
        { ...entry, id: 2, from: "2027-02-01", to: "2027-02-03" },
        { ...entry, id: 3, from: "2027-02-03", to: null },
      ]}
    />,
  );
  expect(text).toContain("Agent A noted that the ticket is needed on Monday, 1 February 2027.");
  expect(text).toContain("from Monday, 1 February 2027 to Wednesday, 3 February 2027.");
  expect(text).toContain("Agent A removed the day it was needed, Wednesday, 3 February 2027.");
});

test("the list can be asked for them", () => {
  const query = parseTicketQuery({ neededBeforeDue: "true", sort: "NEEDED" })!;
  expect(ticketsApiPath(query)).toBe("/api/tickets?neededBeforeDue=true&sort=NEEDED");
  expect(parseTicketQuery({ neededBeforeDue: "1" })).toBeNull();
});
