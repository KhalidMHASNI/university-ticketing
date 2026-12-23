import { useLocale, useTranslations } from "next-intl";
import type { Calendar } from "@/lib/api";
import { type CalendarDay, formatHours, yearDays } from "@/lib/calendar";
import { formatNumber, isolate, regions } from "@/lib/format";
import { inLanguage } from "@/lib/languages";

// A shape for each, besides the colour: a tile, a disc, an outline, nothing
const looks: Record<CalendarDay["state"], string> = {
  open: "rounded-sm bg-resolved-soft text-resolved",
  other: "rounded-full bg-waiting-soft text-waiting font-semibold",
  off: "rounded-sm font-semibold text-ink inset-ring-2 inset-ring-control",
  closed: "text-muted",
};

/** Twelve months on one page. `today` is the day it is in Morocco. */
export function YearOverview({ calendar, year, today }: { calendar: Calendar; year: number; today: string }) {
  const t = useTranslations("calendar");
  const locale = useLocale();
  const days = yearDays(calendar, year);
  const months = Map.groupBy(days, ({ date }) => date.slice(0, 7));
  // Days without a time: any other zone than UTC could move them
  const name = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(regions[locale], { ...options, timeZone: "UTC" }).format(new Date(date));
  // A Monday to a Sunday
  const week = Array.from({ length: 7 }, (_, index) => `2026-06-0${index + 1}`);
  return (
    <div className="@container">
      <ul className="mb-6 flex flex-wrap gap-x-6 gap-y-2">
        {(["open", "other", "off", "closed"] as const).map((state) => {
          const count = days.filter((day) => day.state === state).length;
          return (
            <li key={state} className="flex items-center gap-2 text-sm">
              <span aria-hidden="true" className={`grid size-7 place-items-center ${looks[state]}`}>
                {formatNumber(1, locale)}
              </span>
              <span>
                <span className="font-semibold">{t(`states.${state}`)}</span>{" "}
                <span className="text-muted">{t("count", { count, n: formatNumber(count, locale) })}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="grid gap-x-8 gap-y-7 @md:grid-cols-2 @2xl:grid-cols-3 @5xl:grid-cols-4">
        {[...months].map(([month, days]) => (
          <table key={month} className="h-fit w-full table-fixed text-center text-sm">
            <caption className="mb-1.5 text-start text-base font-semibold first-letter:uppercase">{name(`${month}-01`, { month: "long" })}</caption>
            <thead>
              <tr>
                {week.map((date) => (
                  <th key={date} scope="col" className="pb-1 text-xs font-medium text-muted">
                    <span aria-hidden="true">{name(date, { weekday: "narrow" })}</span>
                    <span className="sr-only">{name(date, { weekday: "long" })}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks(days).map((week, index) => (
                <tr key={index}>
                  {week.map((day, weekday) => (
                    <td key={weekday} className="p-0.5">
                      {day && <Day day={day} today={day.date === today} />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    </div>
  );
}

function Day({ day: { date, state, hours, because }, today }: { day: CalendarDay; today: boolean }) {
  const t = useTranslations("calendar");
  const locale = useLocale();
  const number = formatNumber(Number(date.slice(8)), locale);
  const details = [because && isolate(inLanguage(because, "name", locale)), hours.length > 0 && isolate(formatHours(hours))].filter(Boolean).join(" · ");
  return (
    <>
      <span
        aria-hidden="true"
        title={details || undefined}
        className={`mx-auto grid size-7 place-items-center ${looks[state]} ${today ? "outline-2 outline-offset-1 outline-accent" : ""}`}
      >
        {number}
      </span>
      <span className="sr-only">
        {number}
        {today && `, ${t("today")}`}
        {state !== "open" && `, ${t(`states.${state}`)}`}
        {because && `, ${inLanguage(because, "name", locale)}`}
      </span>
    </>
  );
}

/** Rows from Monday to Sunday, with nothing where the days of other months would be. */
function weeks(days: CalendarDay[]): (CalendarDay | undefined)[][] {
  const before = (new Date(days[0]!.date).getUTCDay() + 6) % 7;
  const cells = [...Array<undefined>(before).fill(undefined), ...days];
  return Array.from({ length: Math.ceil(cells.length / 7) }, (_, week) => Array.from({ length: 7 }, (_, day) => cells[week * 7 + day]));
}
