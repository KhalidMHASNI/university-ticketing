import { useLocale, useTranslations } from "next-intl";
import { Figures } from "@/components/figures";
import { PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { Cell, Row, Table } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { entityName } from "@/lib/entity-name";
import { formatNumber } from "@/lib/format";
import { inLanguage } from "@/lib/languages";
import { currentMonth, formatDuration, formatMonth, formatPercent, formatRating, type Period, shares, type Stats } from "@/lib/stats";
import { BarList } from "./bar-list";
import { FlowChart } from "./flow-chart";

const openStatuses = ["NEW", "IN_PROGRESS", "WAITING"] as const;
const statusBars = { NEW: "fill-new", IN_PROGRESS: "fill-progress", WAITING: "fill-waiting" };
const priorities = ["URGENT", "HIGH", "NORMAL", "LOW"] as const;
const priorityBars = { URGENT: "fill-danger", HIGH: "fill-high", NORMAL: "fill-muted", LOW: "fill-muted" };

function pick<Key extends string>(keys: readonly Key[], counts: Stats["byStatus"]) {
  return shares(keys.map((key) => ({ key, count: counts.find((item) => item.key === key)?.count ?? 0 })));
}

export function StatsReport({ stats, period }: { stats: Stats; period: Period }) {
  const t = useTranslations("statistics");
  const categories = useTranslations("categories");
  const services = useTranslations("serviceChoice");
  const locale = useLocale();
  const number = (value: number) => formatNumber(value, locale);
  /** Nothing to measure is not zero */
  const before = period.month ? formatMonth(stats.previous.from, locale) : t("beforeDays", { count: period.days!, n: number(period.days!) });
  const measured = (
    name: "created" | "resolved" | "inTime" | "time" | "rating",
    value: number | null,
    previous: number | null,
    format: (value: number, locale: Locale) => string = formatNumber,
  ) => ({
    label: t(`${name}.label`),
    value: value === null ? "–" : format(value, locale),
    text: `${t("before", { period: before, value: previous === null ? "–" : format(previous, locale) })} ${
      value === null ? t(`${name as "time"}.none`) : t(`${name}.text`)
    }`,
  });
  const month = period.month && formatMonth(period.month, locale);
  const noneOpen = <p className="text-muted">{t("noneOpen")}</p>;
  const noneCreated = <p className="text-muted">{t("noneCreated")}</p>;
  return (
    <>
      <section aria-labelledby="period">
        <h2 id="period" className="mb-3 text-xl">
          {month ? (period.month === currentMonth() ? t("until", { month }) : month) : t("last", { count: period.days!, n: number(period.days!) })}
        </h2>
        <div className="grid gap-6">
          <Figures
            label={t("figures")}
            items={[
              measured("created", stats.created, stats.previous.created),
              measured("resolved", stats.resolved, stats.previous.resolved),
              measured("inTime", stats.resolvedInTimePercent, stats.previous.resolvedInTimePercent, formatPercent),
              measured("time", stats.averageResolutionHours, stats.previous.averageResolutionHours, formatDuration),
              measured("rating", stats.averageRating, stats.previous.averageRating, formatRating),
            ]}
          />
          <Panel level={3} title={t("flow.title")} description={t(stats.perDay.length > 90 ? "flow.weekly" : "flow.daily")}>
            <FlowChart days={stats.perDay} />
          </Panel>
          <Panel level={3} title={t("byService")} description={t("byServiceText")} flush={stats.byService.length > 0}>
            {stats.byService.length === 0 ? (
              noneCreated
            ) : (
              <Table
                columns={[
                  { label: services("service") },
                  { label: t("created.label"), className: "w-28" },
                  { label: before, className: "w-44" },
                  { label: t("resolved.label"), className: "w-28" },
                  { label: t("inTime.label"), className: "w-40" },
                ]}
              >
                {stats.byService.map(({ service, created, previousCreated, resolved, resolvedInTimePercent }) => (
                  <Row key={service?.id ?? ""}>
                    <Cell wide>{service ? inLanguage(service, "name", locale) : t("noService")}</Cell>
                    <Cell label={t("created.label")}>{number(created)}</Cell>
                    <Cell label={before}>{number(previousCreated)}</Cell>
                    <Cell label={t("resolved.label")}>{number(resolved)}</Cell>
                    <Cell label={t("inTime.label")}>{resolvedInTimePercent === null ? "–" : formatPercent(resolvedInTimePercent, locale)}</Cell>
                  </Row>
                ))}
              </Table>
            )}
          </Panel>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Panel level={3} title={t("byCategory")} description={t("byCategoryText")}>
              {stats.created === 0 ? (
                noneCreated
              ) : (
                <BarList
                  items={shares(stats.byCategory)
                    .sort((a, b) => b.count - a.count)
                    .map((item) => ({ ...item, label: categories(item.key as "OTHER") }))}
                />
              )}
            </Panel>
            <Panel level={3} title={t("byEntity")} description={t("byEntityText")}>
              {stats.byEntity.length === 0 ? (
                noneCreated
              ) : (
                <BarList
                  items={shares(stats.byEntity, stats.created).map(({ entity, count, previous, share }) => ({
                    key: entity.id,
                    count,
                    previous,
                    share,
                    label: (
                      <Link href={`/tickets?entityId=${entity.id}&sort=CREATED`} className="hover:text-accent hover:underline">
                        {entityName(entity, locale)}
                      </Link>
                    ),
                  }))}
                />
              )}
            </Panel>
          </div>
        </div>
      </section>

      <section aria-labelledby="now" className="mt-10">
        <h2 id="now" className="text-xl">
          {t("now")}
        </h2>
        <p className="mb-3 text-sm text-muted">{t("nowText")}</p>
        <div className="grid gap-6">
          <Figures
            label={t("now")}
            items={[
              { label: t("open.label"), value: number(stats.open), text: t("open.text") },
              { label: t("unassigned.label"), value: number(stats.unassigned), text: t("unassigned.text") },
              {
                label: t("overdue.label"),
                value: number(stats.overdue),
                text: t("overdue.text"),
                href: "/tickets?overdue=true&sort=DUE",
                tone: stats.overdue ? "danger" : "off",
              },
            ]}
          />
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Panel level={3} title={t("byStatus")}>
              {stats.open === 0 ? (
                noneOpen
              ) : (
                <BarList
                  items={pick(openStatuses, stats.byStatus).map((item) => ({
                    ...item,
                    className: statusBars[item.key],
                    label: (
                      <Link href={`/tickets?status=${item.key}`} className="rounded-sm hover:underline">
                        <StatusBadge status={item.key} />
                      </Link>
                    ),
                  }))}
                />
              )}
            </Panel>
            <Panel level={3} title={t("byPriority")}>
              {stats.open === 0 ? (
                noneOpen
              ) : (
                <BarList
                  items={pick(priorities, stats.byPriority).map((item) => ({
                    ...item,
                    className: priorityBars[item.key],
                    label: <PriorityBadge priority={item.key} />,
                  }))}
                />
              )}
            </Panel>
          </div>
        </div>
      </section>
    </>
  );
}
