"use client";

import { useLocale, useTranslations } from "next-intl";
import { type RefObject, useEffect, useRef, useState } from "react";
import { SelectField, TextField, useOutcome } from "@/components/form";
import { Button, IconButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Cell, Table } from "@/components/ui/table";
import { routing } from "@/i18n/routing";
import type { CalendarPeriod, DayOff, WorkingHours } from "@/lib/api";
import { workingHoursDayValues } from "@/lib/api-schema";
import { workedMinutes } from "@/lib/calendar";
import { formatNumber } from "@/lib/format";
import { suffixes } from "@/lib/languages";
import { formatColumn } from "@/lib/stats";

/**
 * What a form shows, with the version that goes with it. Saving another part of the calendar raises the version, which
 * this form follows as long as its own part is the same. If that changed too, the old version stays until the API has
 * refused it: only then does the administrator know that saving again replaces what somebody else did.
 */
function useShown<Part>(part: Part, version: number) {
  const { attempt, done, failure, values } = useOutcome();
  const current = JSON.stringify(part);
  const told = done || failure === "conflict" || values.version === undefined;
  const [shown, setShown] = useState({
    part,
    version: told ? version : Number(values.version),
    basis: told ? current : "",
    attempt,
    round: 0,
  });
  if (shown.attempt !== attempt) {
    setShown(told ? { part, version, basis: current, attempt, round: done ? attempt : shown.round } : { ...shown, attempt });
  } else if (shown.version !== version && shown.basis === current) setShown({ ...shown, version });
  return shown;
}

/** Rows to add and remove. `rows` are their numbers, which never come back, `spare` those for people without JavaScript. */
function useRows(count: number, spares: number, firstField: string) {
  const { rows: sent } = useOutcome().values;
  const [{ rows, next }, setRows] = useState(() => {
    const rows = sent === undefined ? [...Array(count).keys()] : sent.split(",").filter(Boolean).map(Number);
    return { rows, next: Math.max(count - 1, ...rows) + 1 };
  });
  const added = useRef<number>(undefined);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (added.current === undefined) return;
    const field = button.current?.form?.elements.namedItem(`${added.current}.${firstField}`);
    if (field instanceof HTMLElement) field.focus();
    added.current = undefined;
  }, [next, firstField]);
  return {
    rows,
    spare: Array.from({ length: spares }, (_, index) => next + index),
    button,
    add: () => {
      added.current = next;
      setRows({ rows: [...rows, next], next: next + 1 });
    },
    remove: (row: number) => {
      setRows({ rows: rows.filter((other) => other !== row), next });
      button.current?.focus();
    },
  };
}

export function ScheduleFields({ schedule, version }: { schedule: WorkingHours[]; version: number }) {
  const shown = useShown(schedule, version);
  return (
    <>
      <input type="hidden" name="version" value={shown.version} />
      <Week key={shown.round} schedule={shown.part} />
    </>
  );
}

/** Seven days with two times of work each, or more where there are more. `prefix` is what the names of the fields begin with. */
function Week({ schedule, prefix = "" }: { schedule: WorkingHours[]; prefix?: string }) {
  const t = useTranslations("calendar");
  const ref = useRef<HTMLDivElement>(null);
  const hoursOf = (day: WorkingHours["day"]) => schedule.filter((hours) => hours.day === day);
  const slots = Array.from({ length: Math.max(2, ...workingHoursDayValues.map((day) => hoursOf(day).length)) }, (_, slot) => slot);
  const copyMonday = () => {
    const field = (name: string) => ref.current?.closest("form")?.elements.namedItem(prefix + name) as HTMLInputElement;
    for (const day of workingHoursDayValues.slice(1, 5)) {
      for (const slot of slots) for (const end of ["opens", "closes"]) field(`${day}.${slot}.${end}`).value = field(`MONDAY.${slot}.${end}`).value;
    }
  };
  return (
    <div ref={ref} data-week>
      <div className="divide-y divide-line">
        {workingHoursDayValues.map((day) => (
          <div key={day} role="group" aria-label={t(`days.${day}`)} className="grid items-center gap-x-4 gap-y-2 py-2.5 sm:grid-cols-[6rem_1fr]">
            <p className="text-sm font-semibold">{t(`days.${day}`)}</p>
            <div className="flex flex-wrap gap-x-8 gap-y-2">
              {slots.map((slot) => {
                const hours = hoursOf(day)[slot];
                const n = String(slot + 1);
                return (
                  <div key={slot} className="flex items-end gap-1 sm:gap-2">
                    <div className="w-32 sm:w-36">
                      <TextField {...time} name={`${prefix}${day}.${slot}.opens`} label={t("opens", { n })} value={hours?.opens} />
                    </div>
                    <span aria-hidden="true" className="pb-1.5 text-muted">
                      –
                    </span>
                    <div className="w-32 sm:w-36">
                      <TextField {...time} name={`${prefix}${day}.${slot}.closes`} label={t("closes", { n })} value={hours?.closes} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <Button variant="quiet" className="mb-4 noscript:hidden" onClick={copyMonday}>
        {t("copyMonday")}
      </Button>
    </div>
  );
}

const time = { type: "time", dir: "ltr", labelHidden: true, required: false } as const;

export function PeriodsFields({ periods, schedule, version }: { periods: CalendarPeriod[]; schedule: WorkingHours[]; version: number }) {
  const shown = useShown(periods, version);
  return (
    <>
      <input type="hidden" name="version" value={shown.version} />
      <PeriodRows key={shown.round} periods={shown.part} schedule={schedule} />
    </>
  );
}

function PeriodRows({ periods, schedule }: { periods: CalendarPeriod[]; schedule: WorkingHours[] }) {
  const t = useTranslations("calendar");
  const { rows, spare, button, add, remove } = useRows(periods.length, 1, "nameFr");
  return (
    <>
      <input type="hidden" name="rows" value={[...rows, ...spare].join()} />
      {rows.length === 0 && <p className="mb-4 text-muted noscript:hidden">{t("noPeriods")}</p>}
      <div className="mb-4 divide-y divide-line border-y border-line empty:hidden">
        {rows.map((row) => (
          <Period key={row} row={row} period={periods[row]} schedule={schedule} onRemove={() => remove(row)} />
        ))}
      </div>
      <div className="not-noscript:hidden">
        {spare.map((row) => (
          <Period key={row} row={row} schedule={schedule} />
        ))}
      </div>
      <AddButton ref={button} onClick={add}>
        {t("addPeriod")}
      </AddButton>
    </>
  );
}

interface PeriodProps {
  row: number;
  period?: CalendarPeriod;
  /** The normal week, to start from */
  schedule: WorkingHours[];
  onRemove?: () => void;
}

function Period({ row, period, schedule, onRemove }: PeriodProps) {
  const t = useTranslations("calendar");
  const locale = useLocale();
  const { errors } = useOutcome();
  const wrong = Object.keys(errors).some((field) => field.startsWith(`${row}.`));
  const hours = period && workedMinutes(period.schedule) / 60;
  return (
    <details open={!period || wrong} className="group">
      <summary className="flex list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-sm py-3">
        <Icon name="next" className="size-4 text-muted group-open:hidden" />
        <Icon name="down" className="hidden size-4 text-muted group-open:block" />
        <span className="min-w-0 grow font-semibold [overflow-wrap:anywhere]">
          {period ? <bdi>{period[`name${suffixes[locale]}`]}</bdi> : t("newPeriod")}
        </span>
        {period && (
          <span className="text-sm text-muted">
            {/* Node and the browser do not put the same kind of space around the dash */}
            <bdi suppressHydrationWarning>{formatColumn({ from: period.startsOn, to: period.endsOn }, locale)}</bdi>
            {" · "}
            {hours ? t("weekly", { count: hours, n: formatNumber(hours, locale) }) : t("states.closed")}
          </span>
        )}
      </summary>
      {/* The hours stay in the page when the period is closed: a change of mind does not cost them */}
      <div className="grid gap-4 pb-4 has-[option[value=closed]:checked]:[&_[data-week]]:hidden">
        <div className="grid items-end gap-4 md:grid-cols-3">
          <Names row={row} item={period} />
          <TextField name={`${row}.startsOn`} type="date" dir="ltr" label={t("startsOn")} value={period?.startsOn} />
          <TextField name={`${row}.endsOn`} type="date" dir="ltr" label={t("endsOn")} value={period?.endsOn} />
          <SelectField
            name={`${row}.hours`}
            label={t("during")}
            value={hours === 0 ? "closed" : "other"}
            options={[
              { value: "other", label: t("states.other") },
              { value: "closed", label: t("states.closed") },
            ]}
          />
        </div>
        <Week schedule={period?.schedule.length ? period.schedule : schedule} prefix={`${row}.`} />
        {onRemove && (
          <Button icon="trash" className="w-fit noscript:hidden" onClick={onRemove}>
            {t("removePeriod")}
          </Button>
        )}
      </div>
    </details>
  );
}

function Names({ row, item }: { row: number; item?: Pick<DayOff, "nameFr" | "nameAr" | "nameEn"> }) {
  const t = useTranslations("calendar");
  return routing.locales.map((locale) => {
    const name = `name${suffixes[locale]}` as const;
    return <TextField key={name} name={`${row}.${name}`} lang={locale} label={t(name)} value={item?.[name]} />;
  });
}

export function DaysOffFields({ daysOff, version }: { daysOff: DayOff[]; version: number }) {
  const shown = useShown(daysOff, version);
  return (
    <>
      <input type="hidden" name="version" value={shown.version} />
      <DayOffRows key={shown.round} daysOff={shown.part} />
    </>
  );
}

function DayOffRows({ daysOff }: { daysOff: DayOff[] }) {
  const t = useTranslations("calendar");
  const { rows, spare, button, add, remove } = useRows(daysOff.length, 3, "date");
  const cells = (row: number) => {
    const dayOff = daysOff[row];
    return (
      <>
        <Cell label={t("date")}>
          <TextField labelHidden name={`${row}.date`} type="date" dir="ltr" label={t("date")} value={dayOff?.date} />
        </Cell>
        <Cell label={t("repeat")}>
          <SelectField
            labelHidden
            name={`${row}.yearly`}
            label={t("repeat")}
            value={String(dayOff?.yearly ?? false)}
            options={[
              { value: "false", label: t("once") },
              { value: "true", label: t("yearly") },
            ]}
          />
        </Cell>
        {routing.locales.map((locale) => {
          const name = `name${suffixes[locale]}` as const;
          return (
            <Cell key={name} wide label={t(name)}>
              <TextField labelHidden name={`${row}.${name}`} lang={locale} label={t(name)} value={dayOff?.[name]} />
            </Cell>
          );
        })}
      </>
    );
  };
  return (
    <>
      <input type="hidden" name="rows" value={[...rows, ...spare].join()} />
      <div className="mb-4 border-y border-line">
        <Table
          columns={[
            { label: t("date"), className: "w-46" },
            { label: t("repeat"), className: "w-36" },
            { label: t("nameFr") },
            { label: t("nameAr") },
            { label: t("nameEn") },
            { label: t("remove"), className: "w-16", hidden: true },
          ]}
        >
          {rows.map((row) => (
            <tr key={row} role="row">
              {cells(row)}
              <Cell>
                <IconButton icon="trash" label={t("remove")} className="noscript:hidden" onClick={() => remove(row)} />
              </Cell>
            </tr>
          ))}
          {spare.map((row) => (
            <tr key={row} role="row" className="not-noscript:hidden!">
              {cells(row)}
              <Cell>{null}</Cell>
            </tr>
          ))}
        </Table>
      </div>
      <AddButton ref={button} onClick={add}>
        {t("addDayOff")}
      </AddButton>
    </>
  );
}

function AddButton({ ref, onClick, children }: { ref: RefObject<HTMLButtonElement | null>; onClick: () => void; children: string }) {
  const t = useTranslations("calendar");
  return (
    <div className="mb-5">
      <Button ref={ref} icon="plus" onClick={onClick} className="noscript:hidden">
        {children}
      </Button>
      <p className="hidden text-sm text-muted noscript:block">{t("withoutScript")}</p>
    </div>
  );
}
