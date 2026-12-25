import type { Locale } from "@/i18n/routing";

// Morocco writes 0-9 and has its own month names in Arabic; "ar" alone leaves both to the ICU version of the server
export const regions = { fr: "fr-FR", ar: "ar-MA-u-nu-latn", en: "en-GB" };

export function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(regions[locale], {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Casablanca",
  }).format(new Date(iso));
}

const steps: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["day", 86_400],
  ["hour", 3600],
  ["minute", 60],
];

/** "3 hours ago", "in 2 days", "now". */
export function formatRelative(iso: string, locale: Locale, now = Date.now()): string {
  const seconds = (Date.parse(iso) - now) / 1000;
  const [unit, length] = steps.find(([, length]) => Math.abs(seconds) >= length) ?? ["second", Infinity];
  // Only "now" as a word: 40 hours ago is one day, but not always "yesterday"
  const numeric = unit === "second" ? "auto" : "always";
  return new Intl.RelativeTimeFormat(regions[locale], { numeric }).format(Math.trunc(seconds / length) || 0, unit);
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(regions[locale]).format(value);
}

/** "340 KB", "2.4 MB". */
export function formatSize(bytes: number, locale: Locale): string {
  const [value, unit] = bytes < 1024 * 1024 ? [Math.ceil(bytes / 1024), "kilobyte"] : [bytes / 1024 / 1024, "megabyte"];
  return new Intl.NumberFormat(regions[locale], { style: "unit", unit, maximumFractionDigits: 1 }).format(value);
}

/** For user text inside a translated sentence: does what <bdi> does, where no element can be used. */
export function isolate(text: string): string {
  return `\u2068${text}\u2069`;
}

/** "mercredi 23 décembre 2026", the day it is in Morocco. */
export function formatDay(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(regions[locale], { dateStyle: "full", timeZone: "Africa/Casablanca" }).format(new Date(iso));
}

/** "23 – 27 décembre 2026". For days without a time, as "2026-12-23". */
export function formatDays(from: string, to: string, locale: Locale): string {
  return new Intl.DateTimeFormat(regions[locale], { dateStyle: "long", timeZone: "UTC" }).formatRange(new Date(from), new Date(to));
}
