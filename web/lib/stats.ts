import type { Locale } from "@/i18n/routing";
import type { components } from "./api-schema";
import { regions } from "./format";

export type Stats = components["schemas"]["Stats"];
export type Day = Stats["perDay"][number];

export const periods = [7, 30, 90, 365] as const;
export type Period = (typeof periods)[number];

/** Reads ?days= of the address: 30 without it, null when it is not one of the choices. */
export function parsePeriod(days: string | string[] | undefined): Period | null {
  if (days === undefined) return 30;
  return periods.find((period) => String(period) === days) ?? null;
}

/** What one column of the chart stands for: a day, or several from the first to the last. */
export interface Column {
  from: string;
  to: string;
  created: number;
  resolved: number;
}

/** One column per day. Beyond 90 days one per week, counted back from today; the first takes the days left over. */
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
