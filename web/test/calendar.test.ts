import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as actions from "@/app/[locale]/(app)/admin/calendar/actions";
import type { Calendar, WorkingHours, Write } from "@/lib/api";
import { inWorkingDays, yearDays } from "@/lib/calendar";
import { emptyForm } from "@/lib/form";

const { api, refresh } = vi.hoisted(() => ({
  api: vi.fn<(path: string, init: Write) => Promise<unknown>>(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async () => (key: string, values?: object) => [key, ...Object.values(values ?? {})].join(" ").replace(/[\u2068\u2069]/g, ""),
}));

beforeEach(() => api.mockResolvedValue({ ok: true, data: undefined }));
afterEach(() => vi.resetAllMocks());

const hours = (day: WorkingHours["day"], opens = "08:30", closes = "16:30"): WorkingHours => ({ day, opens, closes });
const weekdays = (["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"] as const).map((day) => hours(day));
const named = (name: string) => ({ nameFr: name, nameAr: name, nameEn: name });

test("each day of a year is open, in other hours, closed or off", () => {
  const calendar: Calendar = {
    version: 1,
    schedule: weekdays,
    periods: [
      { ...named("short"), startsOn: "2028-02-28", endsOn: "2028-03-01", schedule: [hours("TUESDAY", "09:00", "15:00"), hours("WEDNESDAY", "09:00", "15:00")] },
      { ...named("shut"), startsOn: "2028-08-01", endsOn: "2028-08-01", schedule: [] },
    ],
    daysOff: [
      { ...named("leap"), date: "2024-02-29", yearly: true },
      { ...named("once"), date: "2027-05-03", yearly: false },
      { ...named("saturday"), date: "2020-01-01", yearly: true },
    ],
  };
  const days = new Map(yearDays(calendar, 2028).map((day) => [day.date, day]));
  const state = (date: string) => [days.get(date)!.state, days.get(date)!.because?.nameEn];
  expect(days.size).toBe(366);
  expect(state("2028-02-25")).toEqual(["open", undefined]);
  expect(state("2028-02-26")).toEqual(["closed", undefined]);
  expect(state("2028-02-28")).toEqual(["closed", "short"]);
  expect(state("2028-02-29")).toEqual(["off", "leap"]);
  expect(state("2028-03-01")).toEqual(["other", "short"]);
  expect(days.get("2028-03-01")!.hours).toEqual([hours("WEDNESDAY", "09:00", "15:00")]);
  expect(state("2028-03-02")).toEqual(["open", undefined]);
  expect(state("2028-08-01")).toEqual(["closed", "shut"]);
  expect(state("2028-01-01")).toEqual(["off", "saturday"]);
  expect(state("2028-05-03")).toEqual(["open", undefined]);
  expect(yearDays(calendar, 2027).find(({ date }) => date === "2027-05-03")!.state).toBe("off");
});

test("working hours are told in days of a normal week", () => {
  expect(inWorkingDays(8, weekdays)).toEqual({ days: 1, hours: 0 });
  expect(inWorkingDays(20, weekdays)).toEqual({ days: 2, hours: 4 });
  expect(inWorkingDays(72, weekdays.map(({ day }) => hours(day, "08:00", "15:12")))).toEqual({ days: 10, hours: 0 });
  // Two times of work are still one day
  expect(inWorkingDays(9, [hours("MONDAY", "08:00", "12:00"), hours("MONDAY", "14:00", "17:30")])).toEqual({ days: 1, hours: 1.5 });
});

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ version: "7", ...fields })) data.set(name, value);
  return data;
}
const week = (schedule: WorkingHours[], prefix = "") =>
  Object.fromEntries(
    ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"].flatMap((day) =>
      [0, 1].flatMap((slot) => {
        const found = schedule.filter((hours) => hours.day === day)[slot];
        return [[`${prefix}${day}.${slot}.opens`, found?.opens ?? ""], [`${prefix}${day}.${slot}.closes`, found?.closes ?? ""]];
      }),
    ),
  );
const texts = (errors: object) => Object.fromEntries(Object.entries(errors).map(([field, error]) => [field, (error as { text?: string; key?: string }).text ?? error.key]));

test("a break makes two entries, and a day left empty none", async () => {
  const schedule = [hours("MONDAY", "08:30", "12:30"), hours("MONDAY", "14:30", "18:30")];
  await actions.saveSchedule(emptyForm, form(week(schedule)));
  expect(api.mock.calls).toEqual([["/api/calendar/schedule", { method: "PUT", body: { version: 7, schedule } }]]);
});

test("hours that make no sense never reach the API", async () => {
  const errors = async (...schedule: WorkingHours[]) => texts((await actions.saveSchedule(emptyForm, form(week([...weekdays.slice(1), ...schedule])))).errors);
  expect(await errors(hours("MONDAY", "08:30", ""))).toEqual({ "MONDAY.0.closes": "bothTimes" });
  expect(await errors(hours("MONDAY", "", "12:00"))).toEqual({ "MONDAY.0.opens": "bothTimes" });
  expect(await errors(hours("MONDAY", "12:00", "12:00"))).toEqual({ "MONDAY.0.closes": "closesTooEarly" });
  expect(await errors(hours("MONDAY", "08:00", "12:30"), hours("MONDAY", "12:00", "16:00"))).toEqual({ "MONDAY.1.opens": "hoursOverlap" });
  // Next to each other is fine
  expect(await errors(hours("MONDAY", "12:00", "16:00"), hours("MONDAY", "08:00", "12:00"))).toEqual({});
  expect(await errors(hours("MONDAY", "08:00", "12:00"), hours("MONDAY", "12:00", "16:00"))).toEqual({});
  api.mockClear();
  expect(await actions.saveSchedule(emptyForm, form(week([hours("MONDAY", "08:00", "12:59")])))).toMatchObject({ failure: "invalid", message: "weekTooShort", values: { "MONDAY.0.opens": "08:00" } });
  expect(api).not.toHaveBeenCalled();
});

const period = (row: number, name: string, startsOn: string, endsOn: string, schedule = weekdays, closed = false) => ({
  ...Object.fromEntries(Object.entries({ ...named(name), startsOn, endsOn, hours: closed ? "closed" : "other" }).map(([field, value]) => [`${row}.${field}`, value])),
  ...week(schedule, `${row}.`),
});

test("periods are sent whole: a closed one without hours, a blank row not at all", async () => {
  const fields = { rows: "0,3,4", ...period(0, "A", "2026-07-01", "2026-07-31"), ...period(3, "", "", ""), ...period(4, "B", "2026-08-01", "2026-08-31", weekdays, true) };
  await actions.savePeriods(emptyForm, form(fields));
  expect(api.mock.calls[0]).toEqual([
    "/api/calendar/periods",
    {
      method: "PUT",
      body: {
        version: 7,
        periods: [
          { ...named("A"), startsOn: "2026-07-01", endsOn: "2026-07-31", schedule: weekdays },
          { ...named("B"), startsOn: "2026-08-01", endsOn: "2026-08-31", schedule: [] },
        ],
      },
    },
  ]);
});

test("the page says which two periods overlap", async () => {
  const save = async (...periods: object[]) => texts((await actions.savePeriods(emptyForm, form(Object.assign({ rows: "0,1,2" }, ...periods)))).errors);
  const long = period(0, "Long", "2026-07-01", "2026-08-31");
  expect(await save(long, period(1, "Inside", "2026-08-31", "2026-09-05"), period(2, "After", "2026-09-06", "2026-09-07"))).toEqual({
    "1.startsOn": expect.stringMatching(/^periodsOverlap Long 1 Jul.*31 Aug 2026$/),
  });
  expect(await save(period(1, "Before", "2026-06-01", "2026-07-01"), long)).toEqual({ "0.startsOn": expect.stringContaining("periodsOverlap Before") });
  expect(api).not.toHaveBeenCalled();
});

test("a period with wrong dates or without hours is explained", async () => {
  const errors = async (startsOn: string, endsOn: string, schedule = weekdays) => texts((await actions.savePeriods(emptyForm, form({ rows: "0", ...period(0, "A", startsOn, endsOn, schedule) }))).errors);
  expect(await errors("2026-07-02", "2026-07-01")).toEqual({ "0.endsOn": "endBeforeStart" });
  expect(await errors("2026-02-30", "2101-01-01")).toEqual({ "0.startsOn": "invalidDay", "0.endsOn": "invalidDay" });
  expect(await errors("", "2026-07-01")).toEqual({ "0.startsOn": "required" });
  expect(await errors("2026-01-01", "2027-01-02")).toEqual({ "0.endsOn": "periodTooLong" });
  expect(await errors("2026-07-01", "2026-07-02", [])).toEqual({ "0.hours": "noHours" });
  expect(api).not.toHaveBeenCalled();
  expect(await errors("2026-01-01", "2027-01-01")).toEqual({});
  expect(await errors("2026-01-01", "2026-01-01")).toEqual({});
});

const dayOff = (row: number, name: string, date: string, yearly: boolean) =>
  Object.fromEntries(Object.entries({ ...named(name), date, yearly: String(yearly) }).map(([field, value]) => [`${row}.${field}`, value]));

test("days off keep the row that was emptied out of what is sent, and in what is shown", async () => {
  const state = await actions.saveDaysOff(emptyForm, form({ rows: "0,1,2", ...dayOff(0, "A", "2026-05-01", true), ...dayOff(1, "", "", true), ...dayOff(2, "C", "", false) }));
  expect(texts(state.errors)).toEqual({ "2.date": "required" });
  expect(state.values).toMatchObject({ rows: "0,2", "1.nameFr": "", "2.nameFr": "C" });

  await actions.saveDaysOff(emptyForm, form({ rows: "0,1", ...dayOff(0, "A", "2026-05-01", true), ...dayOff(1, "", "", true) }));
  expect(api.mock.calls).toEqual([["/api/calendar/days-off", { method: "PUT", body: { version: 7, daysOff: [{ ...named("A"), date: "2026-05-01", yearly: true }] } }]]);
});

test("after a change by somebody else nothing typed is lost, and the page is read again", async () => {
  api.mockResolvedValue({ ok: false, failure: "conflict" });
  const fields = dayOff(0, "A", "2026-05-01", false);
  expect(await actions.saveDaysOff(emptyForm, form({ rows: "0", ...fields }))).toEqual({
    attempt: 1,
    failure: "conflict",
    message: "conflict",
    errors: {},
    values: { version: "7", rows: "0", ...fields },
  });
  expect(refresh).toHaveBeenCalledTimes(1);
});
