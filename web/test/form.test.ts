import { redirect } from "next/navigation";
import { expect, test } from "vitest";
import { emptyForm, isTicketNumber, isUuid, keepingText, readForm } from "@/lib/form";
import { formatDate, formatNumber } from "@/lib/format";
import { parseTicketQuery, ticketsApiPath, ticketsHref } from "@/lib/ticket-query";

const id = "10000000-0000-4000-8000-000000000001";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

test("fields are checked, and what was typed comes back", () => {
  const rules = { text: 5, choice: ["A", "B"] };
  expect(readForm(form({ text: " abc ", choice: "B" }), rules)).toEqual({
    values: { text: "abc", choice: "B" },
    errors: {},
    valid: true,
  });
  expect(readForm(form({ text: "abcdef", choice: "C" }), rules)).toEqual({
    values: { text: "abcdef", choice: "C" },
    errors: { text: { key: "tooLong", max: 5 }, choice: { key: "required" } },
    valid: false,
  });
  expect(readForm(form({ text: " \n " }), rules).errors).toEqual({ text: { key: "required" }, choice: { key: "required" } });
});

test("a line break counts as one character", () => {
  expect(readForm(form({ text: "ab\r\ncd" }), { text: 5 })).toMatchObject({ values: { text: "ab\ncd" }, valid: true });
});

test("a request that fails gives the typed text back, a redirect goes through", async () => {
  const broken = keepingText(() => Promise.reject(new TypeError("Failed to fetch")));
  expect(await broken(emptyForm, form({ body: "typed" }))).toEqual({
    attempt: 1,
    failure: "unavailable",
    errors: {},
    values: { body: "typed" },
  });
  const redirecting = keepingText(async () => redirect("/x"));
  await expect(redirecting(emptyForm, form({}))).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT/) });
});

test("ids and numbers from outside", () => {
  expect(isUuid(id)).toBe(true);
  expect(isUuid(`${id}/../x`)).toBe(false);
  expect(["1", "42"].every(isTicketNumber)).toBe(true);
  expect(["0", "-1", "1.5", "1e3", "abc", "1/messages", "9".repeat(20), ""].some(isTicketNumber)).toBe(false);
});

test("the ticket list reads its address and refuses nonsense", () => {
  expect(parseTicketQuery({})).toEqual({ page: 1 });
  expect(parseTicketQuery({ status: "", entityId: "" })).toEqual({ page: 1 });
  expect(parseTicketQuery({ status: "WAITING", entityId: id, page: "3" })).toEqual({
    status: "WAITING",
    entityId: id,
    page: 3,
  });
  for (const nonsense of [{ status: "x" }, { status: ["NEW", "NEW"] }, { entityId: "x" }, { page: "0" }, { page: "x" }]) {
    expect(parseTicketQuery(nonsense)).toBeNull();
  }
});

test("pages start at 1 in the address and at 0 in the API", () => {
  const query = { status: "NEW" as const, entityId: id, page: 3 };
  expect(ticketsHref(query)).toBe(`/tickets?status=NEW&entityId=${id}&page=3`);
  expect(ticketsApiPath(query)).toBe(`/api/tickets?status=NEW&entityId=${id}&page=2`);
  expect(ticketsHref({ page: 1 })).toBe("/tickets");
  expect(ticketsApiPath({ page: 1 })).toBe("/api/tickets");
});

test("dates are in Moroccan time, with the digits used in Morocco", () => {
  // 23:30 UTC in August is already the next day in Casablanca
  expect(formatDate("2026-08-22T23:30:00Z", "fr")).toMatch(/^23 août 2026.*00:30$/);
  expect(formatDate("2026-08-22T23:30:00Z", "en")).toMatch(/^23 Aug 2026.*00:30$/);
  expect(formatDate("2026-08-22T23:30:00Z", "ar")).toMatch(/23.*08.*2026.*00:30/);
  expect(formatNumber(1234, "ar")).toMatch(/^1.234$/);
});

// Fails on a Node older than 22.23.3: Morocco left UTC+1 for good on 2026-09-20, which older time zone data does not know
test("the clock of Morocco before and after September 2026", () => {
  for (const locale of ["fr", "ar", "en"] as const) {
    expect(formatDate("2026-08-01T12:00:00Z", locale)).toMatch(/13:00$/);
    expect(formatDate("2026-12-01T12:00:00Z", locale)).toMatch(/12:00$/);
  }
});
