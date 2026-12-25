import { expect, test } from "vitest";
import {
  columnAt,
  type Day,
  formatColumn,
  formatDuration,
  formatMonth,
  formatPercent,
  labelled,
  parsePeriod,
  place,
  recentMonths,
  shares,
  ticks,
  toColumns,
} from "@/lib/stats";

const days = (count: number): Day[] =>
  Array.from({ length: count }, (_, index) => ({
    date: new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10),
    created: index + 1,
    resolved: 1,
  }));

test("only the periods on offer are read from the address", () => {
  expect(parsePeriod({})).toEqual({ days: 30 });
  expect(parsePeriod({ days: "365" })).toEqual({ days: 365 });
  for (const days of ["", "8", "07", "30.0", "-7", ["7", "30"]]) expect(parsePeriod({ days })).toBeNull();
  expect(parsePeriod({ month: "2026-12" }, "2026-12")).toEqual({ month: "2026-12" });
  for (const month of ["", "2027-01", "2026-13", "2026-1", "1999-12", ["2026-01", "2026-02"]]) expect(parsePeriod({ month }, "2026-12")).toBeNull();
});

test("two years of months, the newest first, in the words of each language", () => {
  const months = recentMonths("2026-02");
  expect(months.slice(0, 3)).toEqual(["2026-02", "2026-01", "2025-12"]);
  expect(months).toHaveLength(24);
  expect(months.at(-1)).toBe("2024-03");
  expect(formatMonth("2026-11", "fr")).toBe("Novembre 2026");
  expect(formatMonth("2026-11", "en", "short")).toBe("Nov 2026");
  expect(formatMonth("2026-11", "ar")).toContain("نونبر");
});

test("up to 90 days each has its column, a year is shown in weeks that end today and lose no day", () => {
  expect(toColumns(days(90))).toHaveLength(90);
  expect(toColumns(days(1))).toEqual([{ from: "2026-01-01", to: "2026-01-01", created: 1, resolved: 1 }]);
  const weeks = toColumns(days(365));
  expect(weeks).toHaveLength(52);
  expect(weeks[0]).toEqual({ from: "2026-01-01", to: "2026-01-08", created: 36, resolved: 8 });
  expect(weeks[1]).toMatchObject({ from: "2026-01-09", to: "2026-01-15", resolved: 7 });
  expect(weeks.at(-1)).toMatchObject({ from: "2026-12-25", to: "2026-12-31" });
  expect(weeks.reduce((sum, { created }) => sum + created, 0)).toBe((365 * 366) / 2);
});

test("the scale is whole, round, and never lower than the highest value", () => {
  expect(ticks(0)).toEqual([0, 1]);
  expect(ticks(1)).toEqual([0, 1]);
  expect(ticks(3)).toEqual([0, 1, 2, 3]);
  expect(ticks(4)).toEqual([0, 2, 4]);
  expect(ticks(16)).toEqual([0, 10, 20]);
  expect(ticks(301)).toEqual([0, 200, 400]);
  for (let highest = 1; highest < 3000; highest++) {
    const scale = ticks(highest);
    expect(scale.at(-1)).toBeGreaterThanOrEqual(highest);
    expect(scale.length).toBeLessThanOrEqual(4);
    expect(scale.every(Number.isInteger)).toBe(true);
  }
});

test("few dates under the columns, always the last one", () => {
  expect(labelled(1)).toEqual([0]);
  expect(labelled(7)).toEqual([0, 2, 4, 6]);
  for (const count of [14, 30, 52, 90]) {
    expect(labelled(count).at(-1)).toBe(count - 1);
    expect(labelled(count)[0]).toBeGreaterThanOrEqual(0);
    expect(labelled(count).length).toBeLessThanOrEqual(5);
  }
});

test("the pointer finds the column that was drawn, also when time runs from right to left", () => {
  expect(place(0, 4, false)).toBe(12.5);
  expect(place(0, 4, true)).toBe(87.5);
  for (const rtl of [false, true]) {
    for (let index = 0; index < 90; index++) expect(columnAt(place(index, 90, rtl) / 100, 90, rtl)).toBe(index);
    expect([columnAt(-0.1, 7, rtl), columnAt(1.1, 7, rtl)].sort()).toEqual([0, 6]);
  }
});

test("shares of nothing are nothing, and something small can be seen", () => {
  expect(shares([{ count: 0 }, { count: 0 }]).map(({ share }) => share)).toEqual([0, 0]);
  expect(shares([{ count: 1 }, { count: 999 }]).map(({ share }) => share)).toEqual([0.01, 0.999]);
  expect(shares([{ count: 5 }], 20)[0]!.share).toBe(0.25);
});

test("figures are rounded without saying something untrue", () => {
  expect(formatPercent(99.7, "en")).toBe("99%");
  expect(formatPercent(0.2, "en")).toBe("1%");
  expect(formatPercent(100, "en")).toBe("100%");
  expect(formatPercent(0, "en")).toBe("0%");
  expect(formatDuration(0.001, "en")).toBe("1 minute");
  expect(formatDuration(0.75, "en")).toBe("45 minutes");
  expect(formatDuration(0.999, "en")).toBe("1 hour");
  expect(formatDuration(5.5, "fr")).toMatch(/^5,5\sheures$/);
  expect(formatDuration(84, "en")).toBe("3.5 days");
});

test("a day stays the same day in every language", () => {
  expect(formatColumn({ from: "2026-12-12", to: "2026-12-12" }, "en")).toMatch(/^Saturday,? 12 December$/);
  expect(formatColumn({ from: "2026-12-06", to: "2026-12-12" }, "fr")).toMatch(/^6.12 déc\. 2026$/);
  expect(formatColumn({ from: "2026-12-12", to: "2026-12-12" }, "ar")).toContain("12");
});
