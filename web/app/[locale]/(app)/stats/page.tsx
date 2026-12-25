import type { Metadata } from "next";
import Form from "next/form";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { FailureMessage } from "@/components/failure-message";
import { Part } from "@/components/part";
import { StatsReport } from "@/components/stats/report";
import { ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { api, getMe } from "@/lib/api";
import { formatDays, formatMonth, parsePeriod, periodQuery, periods, recentMonths, type Stats } from "@/lib/stats";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("statistics");
  return { title: t("title") };
}

export default async function StatsPage({ searchParams }: PageProps<"/[locale]/stats">) {
  const period = parsePeriod(await searchParams);
  if (!period) notFound();
  const me = await getMe();
  if (!me.ok) return <FailureMessage failure={me.failure} />;
  // Not in their menu: the API gives them the figures of their entity, this page is about the whole unit
  if (me.data.role === "REQUESTER") notFound();

  const stats = await api<Stats>(`/api/stats?${periodQuery(period)}`);
  const t = await getTranslations("statistics");
  const locale = await getLocale();
  const months = recentMonths();
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Tabs
              label={t("period")}
              items={periods.map((days) => ({ href: `/stats?days=${days}`, label: formatDays(days, locale), current: days === period.days }))}
            />
            <Form action={`/${locale}/stats`} className="flex gap-2">
              {/* A month is asked for once it is over */}
              <Select name="month" label={t("month")} labelHidden defaultValue={period.month ?? months[1]}>
                {[...new Set([...months, ...(period.month ? [period.month] : [])])].map((month) => (
                  <option key={month} value={month}>
                    {formatMonth(month, locale)}
                  </option>
                ))}
              </Select>
              <button className="button-secondary">{t("choose")}</button>
            </Form>
            <ButtonLink href={`/stats/report?${periodQuery(period)}`} icon="printer">
              {t("report")}
            </ButtonLink>
          </div>
        }
      />
      <Part result={stats}>{(data) => <StatsReport stats={data} period={period} />}</Part>
    </>
  );
}
