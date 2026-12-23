import type { Calendar, DayOff, WorkingHours } from "./api";
import { workingHoursDayValues } from "./api-schema";

type Named = Pick<DayOff, "nameFr" | "nameAr" | "nameEn">;

export interface CalendarDay {
  date: string;
  /** "other" is worked, but in the hours of a period. "off" is a day off, also when it falls on a weekend. */
  state: "open" | "other" | "closed" | "off";
  hours: WorkingHours[];
  /** The day off or the period that makes it different */
  because?: Named;
}

/** What is saved, for each day of a year. Only dates: no moment, so no time zone. */
export function yearDays({ schedule, periods, daysOff }: Calendar, year: number): CalendarDay[] {
  const days: CalendarDay[] = [];
  for (const day = new Date(Date.UTC(year, 0, 1)); day.getUTCFullYear() === year; day.setUTCDate(day.getUTCDate() + 1)) {
    const date = day.toISOString().slice(0, 10);
    const weekday = workingHoursDayValues[(day.getUTCDay() + 6) % 7];
    const dayOff = daysOff.find((off) => off.date === date || (off.yearly && off.date.slice(5) === date.slice(5)));
    const period = periods.find(({ startsOn, endsOn }) => startsOn <= date && date <= endsOn);
    const hours = dayOff ? [] : (period ?? { schedule }).schedule.filter(({ day }) => day === weekday);
    const state = dayOff ? "off" : hours.length === 0 ? "closed" : period ? "other" : "open";
    days.push({ date, state, hours, because: dayOff ?? period });
  }
  return days;
}

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export function workedMinutes(hours: WorkingHours[]): number {
  return hours.reduce((sum, { opens, closes }) => sum + toMinutes(closes) - toMinutes(opens), 0);
}

/** Working hours as days of a normal week, each as long as its worked days are on average. */
export function inWorkingDays(hours: number, schedule: WorkingHours[]): { days: number; hours: number } {
  const week = workedMinutes(schedule);
  const workedDays = countWorkedDays(schedule);
  // Whole numbers until the end: 72 hours of 7.2 a day are not nine days and nearly another one
  const asked = hours * 60 * workedDays;
  return { days: Math.floor(asked / week), hours: (asked % week) / workedDays / 60 };
}

export function countWorkedDays(schedule: WorkingHours[]): number {
  return new Set(schedule.map(({ day }) => day)).size;
}

/** The hours of one day as "08:30–12:30, 14:30–18:30". */
export function formatHours(hours: WorkingHours[]): string {
  return hours.map(({ opens, closes }) => `${opens}–${closes}`).join(", ");
}

/** A day that exists, in the years the API takes. */
export function isDay(date: string): boolean {
  if (!/^2(0\d\d|100)-\d\d-\d\d$/.test(date)) return false;
  const day = new Date(date);
  // JavaScript reads the 30th of February as a day in March
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(date);
}

/** How many days a period lasts, the first and the last included. */
export function lengthInDays(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
}
