import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { FailureMessage } from "@/components/failure-message";
import { PrintButton } from "@/components/print-button";
import { Brand } from "@/components/shell/brand";
import { ButtonLink } from "@/components/ui/button";
import { api, getRole } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { formatDate, formatNumber } from "@/lib/format";
import { inLanguage } from "@/lib/languages";
import { currentMonth, formatColumn, formatDuration, formatMonth, formatPercent, formatRating, parsePeriod, periodQuery, type Stats, weeks } from "@/lib/stats";
import "../../sheet.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("report");
  // Browsers suggest it as the name of the PDF
  return { title: t("title") };
}

/** The statistics as tables on paper, for a meeting or an archive, in the language of the reader. */
export default async function ReportPage({ searchParams }: PageProps<"/[locale]/stats/report">) {
  const period = parsePeriod(await searchParams);
  if (!period) notFound();
  if ((await getRole()) === "REQUESTER") notFound();
  const result = await api<Stats>(`/api/stats?${periodQuery(period)}`);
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
  const counts = (items: { label: string; count: number; previous: number }[], whole: number) =>
    items.toSorted((a, b) => b.count - a.count).map(({ label, count, previous }) => [label, number(count), share(count, whole), number(previous)]);
  const { previous } = stats;
  const [now, before] = period.month
    ? [period.month, previous.from].map((month) => formatMonth(month, locale, "short"))
    : [t("report.current"), t("statistics.previous")];
  const shareHeads = [t("report.count"), t("report.share"), before!];
  const byWeek = (
    <Table
      caption={t("report.byWeek")}
      heads={[t("statistics.flow.week"), t("statistics.flow.created"), t("statistics.flow.resolved")]}
      rows={weeks(stats.perDay).map((week) => [formatColumn(week, locale), number(week.created), number(week.resolved)])}
    />
  );
  // Longer, it would leave the other half of the paper empty
  const fewWeeks = stats.perDay.length <= 31;

  return (
    <>
      <header className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 py-4 print:hidden">
        <ButtonLink href={`/stats?${periodQuery(period)}`} variant="quiet" icon="back">
          {t("report.back")}
        </ButtonLink>
        <PrintButton label={t("receipt.print")} />
        <p className="hidden text-sm text-muted noscript:block">{t("receipt.printYourself")}</p>
      </header>

      <main className="sheet scheme-light mx-auto max-w-[210mm] bg-surface p-5 text-ink shadow-panel sm:p-[14mm] print:p-0 print:shadow-none">
        <Brand className="mb-5" />
        <p className="text-sm text-muted">{t("receipt.unit")}</p>
        <h1 className="text-2xl">{t("report.title")}</h1>
        <p className="border-b-2 border-ink pb-4 print:pb-2">
          {period.month && period.month !== currentMonth()
            ? formatMonth(period.month, locale)
            : formatColumn({ from: stats.perDay[0]!.date, to: stats.perDay.at(-1)!.date }, locale)}
        </p>

        {/* Printed as it stands in the page, so nothing has to be sent or stored. Left empty, it is not on paper */}
        <div className="mt-6 print:mt-3 print:has-placeholder-shown:hidden">
          <label htmlFor="highlights" className="text-base font-semibold">
            {t("report.highlights")}
          </label>
          <textarea
            id="highlights"
            rows={3}
            maxLength={1000}
            autoComplete="off"
            placeholder={t("report.highlightsHint")}
            className="field mt-1 field-sizing-content min-h-20 print:min-h-0 print:border-0 print:p-0"
          />
        </div>

        {/* Two columns that fill by themselves, so that a month stays on one page */}
        <div className="grid gap-x-10 sm:grid-cols-2 print:grid-cols-2">
          <div className="min-w-0">
            <Table
              caption={t("report.period")}
              heads={[t("report.figure"), now!, before!]}
              rows={[
                [t("statistics.created.label"), number(stats.created), number(previous.created)],
                [t("statistics.resolved.label"), number(stats.resolved), number(previous.resolved)],
                [t("statistics.inTime.label"), measured(stats.resolvedInTimePercent, formatPercent), measured(previous.resolvedInTimePercent, formatPercent)],
                [t("statistics.time.label"), measured(stats.averageResolutionHours, formatDuration), measured(previous.averageResolutionHours, formatDuration)],
                [t("statistics.rating.label"), measured(stats.averageRating, formatRating), measured(previous.averageRating, formatRating)],
              ]}
            />
            <Table
              caption={t("statistics.byEntity")}
              heads={[t("tickets.entity"), ...shareHeads]}
              rows={counts(stats.byEntity.map(({ entity, ...figures }) => ({ label: entityName(entity, locale), ...figures })), stats.created)}
              empty={t("statistics.noneCreated")}
            />
          </div>
          <div className="min-w-0">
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
              rows={counts(stats.byCategory.map(({ key, ...figures }) => ({ label: t(`categories.${key as "OTHER"}`), ...figures })), stats.created)}
            />
            {fewWeeks && byWeek}
          </div>
        </div>
        <Table
          caption={t("statistics.byService")}
          heads={[t("serviceChoice.service"), t("statistics.created.label"), before!, t("statistics.resolved.label"), t("statistics.inTime.label")]}
          rows={stats.byService.map((item) => [
            item.service ? inLanguage(item.service, "name", locale) : t("statistics.noService"),
            number(item.created),
            number(item.previousCreated),
            number(item.resolved),
            measured(item.resolvedInTimePercent, formatPercent),
          ])}
          empty={t("statistics.noneCreated")}
        />
        {!fewWeeks && byWeek}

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
      <section className="mt-6 print:mt-4">
        <h2 className="text-base">{caption}</h2>
        <p className="mt-1 text-sm">{empty}</p>
      </section>
    );
  }
  return (
    <table className="mt-6 h-fit w-full text-sm print:mt-4">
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
            <th scope="row" className="py-1 text-start font-normal print:py-0.5 [overflow-wrap:anywhere]">
              <bdi>{name}</bdi>
            </th>
            {figures.map((figure, index) => (
              <td key={index} className="whitespace-nowrap py-1 ps-3 text-end font-medium print:py-0.5">
                {figure}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
