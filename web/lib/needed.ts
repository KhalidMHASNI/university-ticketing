import type { Locale } from "@/i18n/routing";
import { regions } from "./format";
import { toMoroccanClock } from "./moroccan-time";

const DAY = 86_400_000;

/** The days that a ticket can be needed for, as "2026-12-23": today in Morocco to a year from now. The API has the same rule. */
export function neededDays(now = Date.now()): { min: string; max: string } {
  const min = toMoroccanClock(new Date(now).toISOString()).slice(0, 10);
  return { min, max: `${Number(min.slice(0, 4)) + 1}${min.slice(4)}` };
}

export function canBeNeeded(day: string): boolean {
  const { min, max } = neededDays();
  // JavaScript reads the 30th of February as a day in March
  return /^\d{4}-\d\d-\d\d$/.test(day) && !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().startsWith(day) && day >= min && day <= max;
}

/** "tomorrow", "in 3 days": by the calendar, not by hours. */
export function daysFromNow(day: string, locale: Locale, now = Date.now()): string {
  const days = Math.round((Date.parse(day) - Date.parse(neededDays(now).min)) / DAY);
  return new Intl.RelativeTimeFormat(regions[locale], { numeric: "auto" }).format(days, "day");
}
