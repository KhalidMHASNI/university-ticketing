"use server";

import { getLocale, getTranslations } from "next-intl/server";
import type { CalendarPeriod, DayOff, WorkingHours } from "@/lib/api";
import { workingHoursDayValues } from "@/lib/api-schema";
import { isDay, lengthInDays, workedMinutes } from "@/lib/calendar";
import { type FormState, readForm } from "@/lib/form";
import { isolate } from "@/lib/format";
import { inLanguage } from "@/lib/languages";
import { formatColumn } from "@/lib/stats";
import { submit } from "@/lib/submit";

type Fields = Pick<FormState, "errors" | "values">;

const MIN_WEEK = 5 * 60;
const MAX_PERIODS = 50;
const MAX_DAYS_OFF = 200;
const names = ["nameFr", "nameAr", "nameEn"] as const;

export async function saveSchedule(previous: FormState, form: FormData): Promise<FormState> {
  const t = await getTranslations("calendar");
  const { schedule, errors, ...week } = await readWeek(form, "");
  const values = { version: String(form.get("version")), ...week.values };
  if (Object.keys(errors).length > 0) return { attempt: previous.attempt + 1, errors, values };
  if (workedMinutes(schedule) < MIN_WEEK) return refuse(previous, values, t("weekTooShort"));
  return change(previous, values, "schedule", { schedule });
}

export async function savePeriods(previous: FormState, form: FormData): Promise<FormState> {
  const t = await getTranslations("calendar");
  const locale = await getLocale();
  const errors: Fields["errors"] = {};
  const values: Fields["values"] = { version: String(form.get("version")) };
  const read: { row: string; period: CalendarPeriod }[] = [];

  for (const row of rowsOf(form)) {
    const { text, blank } = readRow(form, row, ["startsOn", "endsOn"], { errors, values });
    const week = await readWeek(form, `${row}.`);
    const closed = (values[`${row}.hours`] = String(form.get(`${row}.hours`))) === "closed";
    Object.assign(values, week.values);
    if (blank) continue;

    const { startsOn, endsOn, ...name } = text;
    const wrong = (field: string, message: string) => (errors[`${row}.${field}`] ??= { text: message });
    if (!isDay(startsOn)) wrong("startsOn", t("invalidDay"));
    if (!isDay(endsOn)) wrong("endsOn", t("invalidDay"));
    else if (endsOn < startsOn) wrong("endsOn", t("endBeforeStart"));
    else if (lengthInDays(startsOn, endsOn) > 366) wrong("endsOn", t("periodTooLong"));
    if (!closed) {
      Object.assign(errors, week.errors);
      if (week.schedule.length === 0 && Object.keys(week.errors).length === 0) wrong("hours", t("noHours"));
    }
    read.push({ row, period: { ...name, startsOn, endsOn, schedule: closed ? [] : week.schedule } });
  }
  for (const { row, period } of read) {
    const other = read.find((other) => other.row !== row && startsWithin(period, other.period))?.period;
    if (other) {
      const when = formatColumn({ from: other.startsOn, to: other.endsOn }, locale);
      errors[`${row}.startsOn`] ??= { text: t("periodsOverlap", { name: isolate(inLanguage(other, "name", locale)), when }) };
    }
  }

  values.rows = read.map(({ row }) => row).join();
  if (Object.keys(errors).length > 0) return { attempt: previous.attempt + 1, errors, values };
  if (read.length > MAX_PERIODS) return refuse(previous, values, t("tooManyPeriods", { n: String(MAX_PERIODS) }));
  return change(previous, values, "periods", { periods: read.map(({ period }) => period) });
}

export async function saveDaysOff(previous: FormState, form: FormData): Promise<FormState> {
  const t = await getTranslations("calendar");
  const errors: Fields["errors"] = {};
  const values: Fields["values"] = { version: String(form.get("version")) };
  const read: { row: string; dayOff: DayOff }[] = [];

  for (const row of rowsOf(form)) {
    const { text, blank } = readRow(form, row, ["date"], { errors, values });
    const yearly = (values[`${row}.yearly`] = String(form.get(`${row}.yearly`))) === "true";
    if (blank) continue;
    if (!isDay(text.date)) errors[`${row}.date`] ??= { text: t("invalidDay") };
    read.push({ row, dayOff: { ...text, yearly } });
  }

  values.rows = read.map(({ row }) => row).join();
  if (Object.keys(errors).length > 0) return { attempt: previous.attempt + 1, errors, values };
  if (read.length > MAX_DAYS_OFF) return refuse(previous, values, t("tooManyDaysOff", { n: String(MAX_DAYS_OFF) }));
  return change(previous, values, "days-off", { daysOff: read.map(({ dayOff }) => dayOff) });
}

function refuse(previous: FormState, values: Fields["values"], message: string): FormState {
  return { attempt: previous.attempt + 1, failure: "invalid", message, errors: {}, values };
}

async function change(previous: FormState, values: Fields["values"], part: string, body: object): Promise<FormState> {
  const state = await submit(previous, values, `/api/calendar/${part}`, {
    method: "PUT",
    body: { version: Number(values.version), ...body },
  });
  if (state.failure !== "conflict") return state;
  const t = await getTranslations("calendar");
  return { ...state, message: t("conflict") };
}

/** The numbers of the rows that the page showed, in their order. */
function rowsOf(form: FormData): string[] {
  return String(form.get("rows") ?? "").split(",").filter((row) => /^\d{1,6}$/.test(row));
}

/** Of two periods that overlap, the later one starts within the other. */
function startsWithin(period: CalendarPeriod, other: CalendarPeriod): boolean {
  return isDay(other.startsOn) && other.startsOn <= period.startsOn && period.startsOn <= other.endsOn;
}

/** The names and dates of a row. One that is left blank is no row: that is how to take one away without JavaScript. */
function readRow<Name extends string>(form: FormData, row: string, dates: readonly Name[], { errors, values }: Fields) {
  const fields = [...names, ...dates];
  const read = readForm(form, Object.fromEntries(fields.map((field) => [`${row}.${field}`, 100])));
  Object.assign(values, read.values);
  const blank = Object.values(read.values).every((value) => value === "");
  if (!blank) Object.assign(errors, read.errors);
  const text = Object.fromEntries(fields.map((field) => [field, read.values[`${row}.${field}`]])) as Record<Name | (typeof names)[number], string>;
  return { text, blank };
}

/** The hours of seven days. Two empty fields are no hours. */
async function readWeek(form: FormData, prefix: string): Promise<Fields & { schedule: WorkingHours[] }> {
  const t = await getTranslations("calendar");
  const schedule: WorkingHours[] = [];
  const errors: Fields["errors"] = {};
  const values: Fields["values"] = {};
  for (const day of workingHoursDayValues) {
    for (let slot = 0; form.has(`${prefix}${day}.${slot}.opens`); slot++) {
      const [from, to] = [`${prefix}${day}.${slot}.opens`, `${prefix}${day}.${slot}.closes`];
      const opens = (values[from] = String(form.get(from) ?? ""));
      const closes = (values[to] = String(form.get(to) ?? ""));
      if (opens === "" && closes === "") continue;
      if (!isTime(opens)) errors[from] = { text: t("bothTimes") };
      else if (!isTime(closes)) errors[to] = { text: t("bothTimes") };
      else if (closes <= opens) errors[to] = { text: t("closesTooEarly") };
      else if (schedule.some((other) => other.day === day && opens < other.closes && other.opens < closes)) errors[from] = { text: t("hoursOverlap") };
      schedule.push({ day, opens, closes });
    }
  }
  return { schedule, errors, values };
}

function isTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}
