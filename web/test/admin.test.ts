import { expect, test } from "vitest";
import { announcementState } from "@/lib/announcements";
import { describeAudit } from "@/lib/audit";
import { helpSearch, parseHelpQuery, searchArticles } from "@/lib/help-query";
import { fromMoroccanClock, toMoroccanClock } from "@/lib/moroccan-time";
import { parseText } from "@/lib/plain-text";
import { fold, matches } from "@/lib/text-search";

const id = "10000000-0000-4000-8000-000000000001";

// Like the test of the clock in form.test.ts, this needs the time zone data of Node 22.23.3 or later
test("Moroccan time is one hour ahead of UTC until September 2026, and level with it afterwards", () => {
  for (const [local, utc] of [
    ["2026-08-01T13:00", "2026-08-01T12:00:00.000Z"],
    ["2026-08-01T00:30", "2026-07-31T23:30:00.000Z"],
    ["2026-12-23T10:00", "2026-12-23T10:00:00.000Z"],
    ["2027-07-01T10:00", "2027-07-01T10:00:00.000Z"],
    // Ramadan 2026: level with UTC for a month
    ["2026-03-01T10:00", "2026-03-01T10:00:00.000Z"],
  ] as const) {
    expect(fromMoroccanClock(local)).toBe(utc);
    expect(toMoroccanClock(utc)).toBe(local);
  }
});

test("an hour that came twice is the first one, a skipped one is an hour later", () => {
  const change = [...Array(48).keys()]
    .map((hour) => new Date(Date.UTC(2026, 8, 19, hour)).toISOString())
    .find((iso, _, all) => all.some((other) => other < iso && toMoroccanClock(other) === toMoroccanClock(iso)));
  expect(change).toBeDefined();
  const first = new Date(Date.parse(change!) - 3_600_000).toISOString();
  expect(fromMoroccanClock(toMoroccanClock(change!))).toBe(first);

  // The end of Ramadan 2026: 02:00 became 03:00 on 22 March
  expect(toMoroccanClock(fromMoroccanClock("2026-03-22T02:30")!)).toBe("2026-03-22T03:30");
});

test("only a date and time that exist are taken", () => {
  for (const nonsense of ["", "2026-02-30T10:00", "2026-13-01T10:00", "2026-12-23", "2026-12-23T25:00", "2026-12-23T10:00Z", "x"]) {
    expect(fromMoroccanClock(nonsense)).toBeNull();
  }
});

test("an announcement is planned, then shown, then over", () => {
  const period = { startsAt: "2026-12-23T10:00:00Z", endsAt: "2026-12-23T12:00:00Z" };
  const at = (time: string) => announcementState(period, Date.parse(`2026-12-23T${time}Z`));
  expect([at("09:59:59"), at("10:00:00"), at("11:59:59"), at("12:00:00")]).toEqual(["planned", "shown", "shown", "ended"]);
  expect(announcementState({ ...period, endsAt: null }, Date.parse("2036-01-01T00:00:00Z"))).toBe("shown");
});

test("the audit log knows its routes, whatever the id, and admits what it does not know", () => {
  expect(describeAudit({ method: "PUT", path: `/api/users/${id}/entity` })).toEqual({ sentence: "userAttached", id });
  expect(describeAudit({ method: "GET", path: `/api/tickets/export?entityId=${id}` })).toEqual({ sentence: "ticketsExported", id: undefined, number: undefined });
  expect(describeAudit({ method: "GET", path: `/api/tickets/12/attachments/${id}` })).toEqual({ sentence: "fileRead", id, number: "12" });
  expect(describeAudit({ method: "DELETE", path: `/api/articles/${id}` })).toEqual({ sentence: "articleDeleted", id });
  expect(describeAudit({ method: "POST", path: "/api/entities" })).toEqual({ sentence: "entityAdded", id: undefined });
  for (const [method, path] of [
    ["POST", `/api/entities/${id}`],
    ["DELETE", "/api/entities"],
    ["PUT", "/api/entities/{id}/x"],
    ["PUT", "/api/later"],
  ]) {
    expect(describeAudit({ method: method!, path: path! })).toBeNull();
  }
});

test("a plain text has headings, paragraphs and lists", () => {
  expect(parseText("Intro\nsur deux lignes.\n\nAvant de commencer\n\n1. Un\n2) Deux\n\nPuis :\n- a\n• b\nfin\n\nDernière ligne")).toEqual([
    { type: "paragraph", text: "Intro\nsur deux lignes." },
    { type: "heading", text: "Avant de commencer" },
    { type: "list", ordered: true, start: 1, items: ["Un", "Deux"] },
    { type: "paragraph", text: "Puis :" },
    { type: "list", ordered: false, start: 1, items: ["a", "b"] },
    { type: "paragraph", text: "fin" },
    // Nothing under it, so not a heading
    { type: "paragraph", text: "Dernière ligne" },
  ]);
  expect(parseText("3. Trois")).toEqual([{ type: "list", ordered: true, start: 3, items: ["Trois"] }]);
  // A year, a dash inside a word and an empty text are not lists
  expect(parseText("2026. Rien\n-x").map(({ type }) => type)).toEqual(["paragraph"]);
  expect(parseText(" \n ")).toEqual([]);
});

test("people are found without accents, capitals or Arabic vowel signs, by words in any order", () => {
  const text = fold("Gérante Déléguée gerante@example.com كُلِّيَّة العلوم");
  for (const query of ["", "gerante", "DELEG gér", "كلية", " example "]) expect(matches(text, query)).toBe(true);
  expect(matches(text, "gerante agent")).toBe(false);
});

test("the help centre reads its address and writes it back", () => {
  expect(parseHelpQuery({ q: " wifi & co ", category: "NETWORK" })).toEqual({ q: "wifi & co", category: "NETWORK" });
  expect(helpSearch({ q: "wifi & co", category: "NETWORK" })).toBe("?q=wifi+%26+co&category=NETWORK");
  expect(helpSearch(parseHelpQuery({ q: " ", category: "" })!)).toBe("");
  expect(parseHelpQuery({ q: "x".repeat(101) })!.q).toHaveLength(100);
  for (const nonsense of [{ category: "x" }, { q: ["a", "b"] }]) expect(parseHelpQuery(nonsense)).toBeNull();
});

test("an article is found in any language, with the apostrophe of the keyboard, and never while it is a draft", () => {
  const article = { id, category: "OTHER" as const, titleFr: "L’accès à distance", titleAr: "الولوج", titleEn: "Access", bodyFr: "x", bodyAr: "y", bodyEn: "z", published: true, version: 1 };
  for (const query of ["l'acces", "L’ACCÈS distance", "الولوج", "access"]) expect(searchArticles([article], query)).toEqual([article]);
  expect(searchArticles([article], "wifi")).toEqual([]);
  expect(searchArticles([{ ...article, published: false }])).toEqual([]);
});
