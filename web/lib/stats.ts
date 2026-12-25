import type { Locale } from "@/i18n/routing";
import type { components } from "./api-schema";
import { regions } from "./format";
import { toMoroccanClock } from "./moroccan-time";

export type Stats = components["schemas"]["Stats"];
export type Day = Stats["perDay"][number];

export const periods = [7, 30, 90, 365] as const;
/** The last days including today, or a calendar month such as "2026-11". */
export type Period = { days: (typeof periods)[number]; month?: undefined } | { days?: undefined; month: string };

type Param = string | string[] | undefined;

/** Reads ?days= or ?month= of the address: 30 days without them, null when it is not a choice there is. */
export function parsePeriod({ days, month }: { days?: Param; month?: Param }, today = currentMonth()): Period | null {
  // No month is before the app, and the figures of a month to come would all be zero
  if (month !== undefined) return typeof month === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(month) && month <= today ? { month } : null;
  if (days === undefined) return { days: 30 };
  const known = periods.find((period) => String(period) === days);
  return known ? { days: known } : null;
}

export const periodQuery = (period: Period) => (period.month ? `month=${period.month}` : `days=${period.days}`);

/** In Morocco, where a month begins an hour earlier than in UTC for most of the year. */
export const currentMonth = () => toMoroccanClock(new Date().toISOString()).slice(0, 7);

/** The last two years, the newest first. */
export function recentMonths(today = currentMonth()): string[] {
  const [year, month] = today.split("-").map(Number) as [number, number];
  return Array.from({ length: 24 }, (_, back) => new Date(Date.UTC(year, month - 1 - back, 1)).toISOString().slice(0, 7));
}

/** What one column of the chart stands for: a day, or several from the first to the last. */
export interface Column {
  from: string;
  to: string;
  created: number;
  resolved: number;
}

/** One column per day. Beyond 90 days one per week, counted back from the last day; the first takes the days left over. */
export function toColumns(days: Day[]): Column[] {
  return group(days, days.length > 90 ? 7 : 1);
}

/** One entry per week, for a table: a year stays readable. */
export const weeks = (days: Day[]) => group(days, 7);

function group(days: Day[], size: number): Column[] {
  const left = days.length % size;
  const columns: Column[] = [];
  days.forEach(({ date, created, resolved }, index) => {
    const at = Math.max(Math.floor((index - left) / size), 0);
    const column = (columns[at] ??= { from: date, to: date, created: 0, resolved: 0 });
    column.to = date;
    column.created += created;
    column.resolved += resolved;
  });
  return columns;
}

/** At most four round values from 0 to the highest or above it. Whole ones: nobody opens half a ticket. */
export function ticks(highest: number): number[] {
  const least = Math.max(highest, 1) / 3;
  const power = 10 ** Math.max(Math.floor(Math.log10(least)), 0);
  const step = [1, 2, 5, 10].map((digit) => digit * power).find((step) => step >= least)!;
  return Array.from({ length: Math.ceil(Math.max(highest, 1) / step) + 1 }, (_, index) => index * step);
}

/** The columns that get a date under them: at most five, evenly spread, always with the last one. */
export function labelled(count: number): number[] {
  const step = Math.ceil(count / 5);
  return Array.from({ length: Math.ceil(count / step) }, (_, index) => count - 1 - index * step).reverse();
}

/** The middle of a column in percent of the width. In Arabic time runs from right to left, like the text. */
export function place(index: number, count: number, rtl: boolean): number {
  const middle = ((index + 0.5) / count) * 100;
  return rtl ? 100 - middle : middle;
}

/** The column under a pointer, from its distance to the left edge as a share of the width. */
export function columnAt(share: number, count: number, rtl: boolean): number {
  return Math.min(Math.max(Math.floor((rtl ? 1 - share : share) * count), 0), count - 1);
}

const total = (counts: { count: number }[]) => counts.reduce((sum, { count }) => sum + count, 0);

/** Each count with its share of them all. What is there never looks like nothing. */
export function shares<T extends { count: number }>(counts: T[], whole = total(counts)): (T & { share: number })[] {
  return counts.map((item) => ({ ...item, share: item.count && Math.max(item.count / whole, 0.01) }));
}

// The API sends days of Casablanca without a time: any other zone than UTC could move them
const dayFormat = (locale: Locale, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(regions[locale], { ...options, timeZone: "UTC" });

/** "12 Dec", for the axis. */
export function formatDay(date: string, locale: Locale): string {
  return dayFormat(locale, { day: "numeric", month: "short" }).format(new Date(date));
}

/** "November 2026", with a capital in every language because it stands alone; "Nov 2026" at the head of a column. */
export function formatMonth(date: string, locale: Locale, month: "long" | "short" = "long"): string {
  const text = dayFormat(locale, { month, year: "numeric" }).format(new Date(date));
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** "Saturday 12 December", or "6–12 Dec 2026". */
export function formatColumn({ from, to }: Pick<Column, "from" | "to">, locale: Locale): string {
  if (from === to) return dayFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(new Date(from));
  return dayFormat(locale, { day: "numeric", month: "short", year: "numeric" }).formatRange(new Date(from), new Date(to));
}

export function formatDays(count: number, locale: Locale): string {
  return new Intl.NumberFormat(regions[locale], { style: "unit", unit: "day", unitDisplay: "long" }).format(count);
}

/** "25 minutes", "5.5 hours", "3.2 days": the unit that says it best. With a space that lets it break in a narrow field. */
export function formatDuration(hours: number, locale: Locale): string {
  const minutes = Math.round(hours * 60);
  const [value, unit] = minutes < 60 ? [Math.max(minutes, 1), "minute"] : hours < 48 ? [hours, "hour"] : [hours / 24, "day"];
  return new Intl.NumberFormat(regions[locale], { style: "unit", unit, unitDisplay: "long", maximumFractionDigits: 1 })
    .format(value)
    .replace(/\s/g, " ");
}

/** Without decimals, but never "100%" when one was late, nor "0%" when one was in time. */
export function formatPercent(percent: number, locale: Locale): string {
  const whole = percent > 0 && percent < 100 ? Math.min(Math.max(Math.round(percent), 1), 99) : percent;
  return new Intl.NumberFormat(regions[locale], { style: "percent" }).format(whole / 100);
}

export function formatRating(rating: number, locale: Locale): string {
  return new Intl.NumberFormat(regions[locale], { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(rating);
}
