import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import { GET } from "@/app/[locale]/(app)/tickets/[number]/calendar/route";
import { Agenda } from "@/components/ticket/agenda";
import { agendaWeeks } from "@/lib/agenda";
import type { Calendar, Ticket } from "@/lib/api";
import { allDayEvent } from "@/lib/ics";
import { openedFrom, parseTicketQuery, ticketsApiPath, ticketsHref } from "@/lib/ticket-query";
import messages from "@/messages/en.json";

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string, values?: object) => (values ? `${key} ${JSON.stringify(values)}` : key) }));
vi.mock("@/i18n/navigation", () => ({
  redirect: ({ href }: { href: string }) => Response.redirect(`http://x${href}`),
  Link: ({ href, children }: { href: string; children: string }) => <a href={href}>{children}</a>,
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

const named = (name: string) => ({ nameFr: name, nameAr: name, nameEn: name });
const week = (["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"] as const).map((day) => ({ day, opens: "08:30", closes: "16:30" }));
const calendar: Calendar = {
  version: 1,
  schedule: week,
  periods: [{ ...named("Exams"), startsOn: "2027-01-10", endsOn: "2027-01-12", schedule: week }],
  daysOff: [{ ...named("New year"), date: "2020-01-01", yearly: true }],
};
const person = { id: "u", name: "Demandeur A" };
const ticket = (number: number, neededOn: string) =>
  ({ number, neededOn, subject: `Subject ${number}`, entity: { id: "e", ...named("Entity A") }, status: "NEW", priority: "LOW", category: "OTHER", requester: person, createdAt: "2026-12-01T10:00:00Z", dueAt: "2026-12-29T10:00:00Z", neededBeforeDue: false }) as Ticket;

test("six weeks from today, also over the new year, with what is off and what is special", () => {
  // A Wednesday, a Sunday and the last of the 42 days
  const weeks = agendaWeeks(calendar, [ticket(1, "2026-12-23"), ticket(2, "2026-12-27"), ticket(3, "2027-02-02")], "2026-12-23");
  expect(weeks.map(({ from, to }) => [from, to])).toEqual([
    ["2026-12-23", "2026-12-27"],
    ["2026-12-28", "2027-01-03"],
    ["2027-01-04", "2027-01-10"],
    ["2027-01-11", "2027-01-17"],
    ["2027-01-18", "2027-01-24"],
    ["2027-01-25", "2027-01-31"],
    ["2027-02-01", "2027-02-02"],
  ]);
  expect(weeks.map(({ days }) => days.map(({ date, state, tickets }) => [date.slice(5), state, ...tickets.map(({ number }) => number)]))).toEqual([
    [["12-23", "open", 1], ["12-27", "closed", 2]],
    [["01-01", "off"]],
    [], [], [], [],
    [["02-02", "open", 3]],
  ]);
  expect(weeks.map(({ periods }) => periods.length)).toEqual([0, 0, 1, 1, 0, 0, 0]);

  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
      <Agenda weeks={weeks} query={{ agenda: true, page: 1 }} isRequester={false} />
    </NextIntlClientProvider>,
  );
  for (const text of ["Day off: New year", "January 2027: other hours.", messages.calendar.states.closed, messages.agenda.nothing]) expect(html).toContain(text);
  // One after the other, and back to the agenda
  expect(html).toContain('href="/tickets/1?list=agenda%3Dtrue&amp;then=2-3"');
});

test("the agenda is the list of the same filters, for six weeks", () => {
  const query = parseTicketQuery({ agenda: "true", priority: "HIGH" })!;
  expect(ticketsHref(query)).toBe("/tickets?priority=HIGH&agenda=true");
  expect(ticketsApiPath(query)).toBe("/api/tickets?priority=HIGH&sort=NEEDED&neededWithin=42");
  expect(ticketsHref(openedFrom({ list: "agenda=true" }).list)).toBe("/tickets?agenda=true");
  expect(parseTicketQuery({ agenda: "1" })).toBeNull();
});

test("the file for a calendar is one whole day, without the subject", async () => {
  vi.stubEnv("AUTH_URL", "https://tickets.test/");
  const get = () => GET(new Request("http://x"), { params: Promise.resolve({ locale: "fr", number: "7" }) });
  api.mockResolvedValue({ ok: true, data: { ...ticket(7, "2026-12-30"), version: 4, service: null } });
  const response = await get();
  expect(response.headers.get("content-disposition")).toBe('attachment; filename="ticket-7.ics"');
  const file = await response.text();
  for (const line of ["UID:ticket-7@tickets.test", "SEQUENCE:4", "DTSTART;VALUE=DATE:20261230", "URL:https://tickets.test/fr/tickets/7"]) expect(file).toContain(`${line}\r\n`);
  expect(file).not.toContain("Subject");

  api.mockResolvedValue({ ok: true, data: { ...ticket(7, "2026-12-30"), neededOn: null } });
  expect((await get()).headers.get("location")).toBe("http://x/tickets/7");
});

test("long lines are folded by their bytes and special characters escaped", () => {
  const summary = `a,b;c\\d\n${"تذكرة ".repeat(30)}`;
  const file = allDayEvent({ uid: "u", sequence: 1, day: "2026-12-30", summary, url: "https://x" }, new Date("2026-12-23T10:00:00.123Z"));
  expect(file).toContain("DTSTAMP:20261223T100000Z\r\n");
  for (const line of file.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  expect(file.replaceAll("\r\n ", "")).toContain(`SUMMARY:a\\,b\\;c\\\\d\\n${"تذكرة ".repeat(30)}\r\n`);
});
