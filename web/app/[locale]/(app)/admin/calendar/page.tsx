import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DaysOffFields, PeriodsFields, ScheduleFields } from "@/components/admin/calendar-fields";
import { YearOverview } from "@/components/admin/year-overview";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SubmitButton } from "@/components/form";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { adminApi } from "@/lib/admin";
import type { Calendar } from "@/lib/api";
import { workedMinutes } from "@/lib/calendar";
import { formatNumber } from "@/lib/format";
import { toMoroccanClock } from "@/lib/moroccan-time";
import { saveDaysOff, savePeriods, saveSchedule } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("calendar");
  return { title: t("title") };
}

export default async function CalendarPage({ searchParams }: PageProps<"/[locale]/admin/calendar">) {
  const today = toMoroccanClock(new Date().toISOString()).slice(0, 10);
  const { year: asked = today.slice(0, 4) } = await searchParams;
  // The years the API takes
  if (typeof asked !== "string" || !/^2(0\d\d|100)$/.test(asked)) notFound();
  const year = Number(asked);
  const calendar = await adminApi<Calendar>("/api/calendar");
  if (!calendar.ok) return <FailureMessage failure={calendar.failure} />;

  const t = await getTranslations("calendar");
  const locale = await getLocale();
  const { version, schedule, periods, daysOff } = calendar.data;
  const hours = workedMinutes(schedule) / 60;
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="grid gap-6">
        <Panel
          title={asked}
          description={t("overview")}
          actions={
            <nav aria-label={t("otherYears")} className="flex gap-2">
              {year > 2000 && (
                <ButtonLink href={`/admin/calendar?year=${year - 1}`} scroll={false} icon="back">
                  {year - 1}
                </ButtonLink>
              )}
              {year < 2100 && (
                <ButtonLink href={`/admin/calendar?year=${year + 1}`} scroll={false} icon="next">
                  {year + 1}
                </ButtonLink>
              )}
            </nav>
          }
        >
          <YearOverview calendar={calendar.data} year={year} today={today} />
        </Panel>

        <Panel title={t("schedule")} description={t("scheduleText", { count: hours, n: formatNumber(hours, locale) })}>
          <ActionForm action={saveSchedule} done={t("scheduleSaved")}>
            <ScheduleFields schedule={schedule} version={version} />
            <SubmitButton className="button-secondary">{t("saveSchedule")}</SubmitButton>
          </ActionForm>
        </Panel>

        <Panel title={t("periods")} description={t("periodsText")}>
          <ActionForm action={savePeriods} done={t("periodsSaved")}>
            <PeriodsFields periods={periods} schedule={schedule} version={version} />
            <SubmitButton className="button-secondary">{t("savePeriods")}</SubmitButton>
          </ActionForm>
        </Panel>

        <Panel title={t("daysOff")} description={t("daysOffText")}>
          <Notice className="mb-4" title={t("moon")}>
            {t("moonText")}
          </Notice>
          <ActionForm action={saveDaysOff} done={t("daysOffSaved")}>
            <DaysOffFields daysOff={daysOff} version={version} />
            <SubmitButton className="button-secondary">{t("saveDaysOff")}</SubmitButton>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
