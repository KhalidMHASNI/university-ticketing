import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { FailureMessage } from "@/components/failure-message";
import { Part } from "@/components/part";
import { StatsReport } from "@/components/stats/report";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { api, getMe } from "@/lib/api";
import { formatDays, parsePeriod, periods, type Stats } from "@/lib/stats";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("statistics");
  return { title: t("title") };
}

export default async function StatsPage({ searchParams }: PageProps<"/[locale]/stats">) {
  const period = parsePeriod((await searchParams).days);
  if (!period) notFound();
  const me = await getMe();
  if (!me.ok) return <FailureMessage failure={me.failure} />;
  // Not in their menu: the API gives them the figures of their entity, this page is about the whole unit
  if (me.data.role === "REQUESTER") notFound();

  const stats = await api<Stats>(`/api/stats?days=${period}`);
  const t = await getTranslations("statistics");
  const locale = await getLocale();
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Tabs
              label={t("period")}
              items={periods.map((days) => ({ href: `/stats?days=${days}`, label: formatDays(days, locale), current: days === period }))}
            />
            <ButtonLink href={`/stats/report?days=${period}`} icon="printer">
              {t("report")}
            </ButtonLink>
          </div>
        }
      />
      <Part result={stats}>{(data) => <StatsReport stats={data} period={period} />}</Part>
    </>
  );
}
