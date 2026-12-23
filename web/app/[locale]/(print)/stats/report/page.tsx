import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { FailureMessage } from "@/components/failure-message";
import { PrintButton } from "@/components/print-button";
import { ButtonLink } from "@/components/ui/button";
import { api, getMe } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { formatDate, formatNumber } from "@/lib/format";
import { formatColumn, formatDuration, formatPercent, formatRating, parsePeriod, type Stats, weeks } from "@/lib/stats";
import "../../sheet.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("report");
  // Browsers suggest it as the name of the PDF
  return { title: t("title") };
}

/** The statistics as tables on paper, for a meeting or an archive, in the language of the reader. */
export default async function ReportPage({ searchParams }: PageProps<"/[locale]/stats/report">) {
  const period = parsePeriod((await searchParams).days);
  if (!period) notFound();
  const me = await getMe();
  if (me.ok && me.data.role === "REQUESTER") notFound();
  const result = me.ok ? await api<Stats>(`/api/stats?days=${period}`) : me;
  if (!result.ok) {
    return (
      <main className="px-4">
        <FailureMessage failure={result.failure} />
      </main>
    );
  }

  const stats = result.data;
  const t = await getTranslations();
  const locale = await getLocale();
  const number = (value: number) => formatNumber(value, locale);
  const measured = (value: number | null, format: typeof formatPercent) => (value === null ? "–" : format(value, locale));
  const share = (count: number, whole: number) => formatPercent(whole ? (count / whole) * 100 : 0, locale);
  const counts = (items: { label: string; count: number }[], whole: number) =>
    items.toSorted((a, b) => b.count - a.count).map(({ label, count }) => [label, number(count), share(count, whole)]);
  const shareHeads = [t("report.count"), t("report.share")];

  return (
    <>
      <header className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 py-4 print:hidden">
        <ButtonLink href={`/stats?days=${period}`} variant="quiet" icon="back">
          {t("report.back")}
        </ButtonLink>
        <PrintButton label={t("receipt.print")} />
        <p className="hidden text-sm text-muted noscript:block">{t("receipt.printYourself")}</p>
      </header>

      <main className="sheet scheme-light mx-auto max-w-[210mm] bg-surface p-5 text-ink shadow-panel sm:p-[14mm] print:p-0 print:shadow-none">
        <p className="text-sm text-muted">{t("receipt.unit")}</p>
        <h1 className="text-2xl">{t("report.title")}</h1>
        <p className="border-b-2 border-ink pb-4">{formatColumn({ from: stats.perDay[0]!.date, to: stats.perDay.at(-1)!.date }, locale)}</p>

        <div className="grid gap-x-10 sm:grid-cols-2 print:grid-cols-2">
          <Table
            caption={t("report.period")}
            rows={[
              [t("statistics.created.label"), number(stats.created)],
              [t("statistics.resolved.label"), number(stats.resolved)],
              [t("statistics.inTime.label"), measured(stats.resolvedInTimePercent, formatPercent)],
              [t("statistics.time.label"), measured(stats.averageResolutionHours, formatDuration)],
              [t("statistics.rating.label"), measured(stats.averageRating, formatRating)],
            ]}
          />
          <Table
            caption={t("statistics.now")}
            rows={[
              [t("statistics.open.label"), number(stats.open)],
              [t("statistics.unassigned.label"), number(stats.unassigned)],
              [t("statuses.WAITING"), number(stats.waiting)],
              [t("statistics.overdue.label"), number(stats.overdue)],
            ]}
          />
          <Table
            caption={t("statistics.byCategory")}
            heads={[t("tickets.category"), ...shareHeads]}
            rows={counts(stats.byCategory.map(({ key, count }) => ({ label: t(`categories.${key as "OTHER"}`), count })), stats.created)}
          />
          <Table
            caption={t("statistics.byEntity")}
            heads={[t("tickets.entity"), ...shareHeads]}
            rows={counts(stats.byEntity.map(({ entity, count }) => ({ label: entityName(entity, locale), count })), stats.created)}
            empty={t("statistics.noneCreated")}
          />
        </div>
        <Table
          caption={t("report.byWeek")}
          heads={[t("statistics.flow.week"), t("statistics.flow.created"), t("statistics.flow.resolved")]}
          rows={weeks(stats.perDay).map((week) => [formatColumn(week, locale), number(week.created), number(week.resolved)])}
        />

        <footer className="mt-6 border-t border-line pt-3 text-xs text-muted">
          <p>{t("report.method")}</p>
          <p className="mt-1">{t("receipt.printed", { when: formatDate(new Date().toISOString(), locale) })}</p>
        </footer>
      </main>
    </>
  );
}

/** The first column names the row, the others are figures. */
function Table({ caption, heads, rows, empty }: { caption: string; heads?: string[]; rows: string[][]; empty?: ReactNode }) {
  if (rows.length === 0) {
    return (
      <section className="mt-6">
        <h2 className="text-base">{caption}</h2>
        <p className="mt-1 text-sm">{empty}</p>
      </section>
    );
  }
  return (
    <table className="mt-6 h-fit w-full text-sm">
      <caption className="pb-1 text-start text-base font-semibold">{caption}</caption>
      {heads && (
        <thead>
          <tr className="border-b border-ink text-xs">
            {heads.map((head, index) => (
              <th key={head} scope="col" className={`py-1 font-normal ${index ? "ps-3 text-end" : "text-start"}`}>
                {head}
              </th>
            ))}
          </tr>
        </thead>
      )}
      <tbody>
        {rows.map(([name, ...figures]) => (
          <tr key={name} className="break-inside-avoid border-b border-line">
            <th scope="row" className="py-1 text-start font-normal [overflow-wrap:anywhere]">
              <bdi>{name}</bdi>
            </th>
            {figures.map((figure, index) => (
              <td key={index} className="whitespace-nowrap py-1 ps-3 text-end font-medium">
                {figure}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
