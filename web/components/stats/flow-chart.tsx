import { useLocale, useTranslations } from "next-intl";
import { Cell, Row, Table } from "@/components/ui/table";
import { formatNumber } from "@/lib/format";
import { type Day, formatColumn, formatDay, labelled, place, ticks, toColumns } from "@/lib/stats";
import { FlowReader } from "./flow-reader";

const HALF = 92;
const HEIGHT = 2 * HALF + 2;

/** In percent of the width, but never a slab when there are few. Classes, because an SVG attribute has no min(). */
function barWidth(count: number) {
  if (count <= 7) return "[width:min(9%,1.5rem)]";
  if (count <= 14) return "[width:min(4.6%,1.5rem)]";
  if (count <= 31) return "[width:min(2.2%,1.5rem)]";
  if (count <= 60) return "[width:1.2%]";
  return "[width:0.75%]";
}

/**
 * Opened tickets above a line, resolved ones below it, on one scale: the side tells them apart, not only the colour.
 * Time runs along the line in the direction of the text, as on the track of a status or the bar of a due date.
 * The exact values are in the reader (pointer, finger or arrow keys) and in the table.
 */
export function FlowChart({ days }: { days: Day[] }) {
  const t = useTranslations("statistics.flow");
  const locale = useLocale();
  const rtl = locale === "ar";
  const columns = toColumns(days);
  const weekly = columns.length < days.length;
  const highest = Math.max(...columns.flatMap(({ created, resolved }) => [created, resolved]), 0);
  if (highest === 0) return <p className="py-6 text-muted">{t("empty")}</p>;

  const scale = ticks(highest);
  const top = scale.at(-1)!;
  // Something small beside something big must still be there
  const length = (value: number) => value && Math.max((value / top) * HALF, 2);
  const sum = (key: "created" | "resolved") => formatNumber(days.reduce((total, day) => total + day[key], 0), locale);
  const rows = columns.map((column) => ({
    label: formatColumn(column, locale),
    created: formatNumber(column.created, locale),
    resolved: formatNumber(column.resolved, locale),
  }));

  return (
    <>
      <div className="@container grid grid-cols-[2.25rem_minmax(0,1fr)]">
        <svg className="col-start-1 row-start-2 w-full overflow-visible fill-muted text-xs" height={HEIGHT} aria-hidden="true">
          {scale.flatMap((value) =>
            (value ? [HALF - (value / top) * HALF, HALF + 2 + (value / top) * HALF] : [HALF + 1]).map((y) => (
              <text key={y} x={rtl ? 8 : 28} y={y} dy="0.32em" textAnchor="end">
                {formatNumber(value, locale)}
              </text>
            )),
          )}
        </svg>
        <FlowReader
          rows={rows}
          whole={{ label: t("whole"), created: sum("created"), resolved: sum("resolved") }}
          names={{ created: t("created"), resolved: t("resolved"), choose: t(weekly ? "chooseWeek" : "chooseDay") }}
          rtl={rtl}
        >
          <svg className="relative block w-full" height={HEIGHT} aria-hidden="true">
            {scale.slice(1).flatMap((value) =>
              [HALF - (value / top) * HALF, HALF + 1 + (value / top) * HALF].map((y) => (
                <rect key={y} y={y} width="100%" height="1" className="fill-line" />
              )),
            )}
            {/* Each half cuts off the end on the line, so that only the free end is round */}
            <svg width="100%" height={HALF}>
              {columns.map(({ from, created }, index) => (
                <Bar key={from} x={place(index, columns.length, rtl)} y={HALF - length(created)} height={length(created) && length(created) + 4} className={`origin-bottom fill-new ${barWidth(columns.length)}`} />
              ))}
            </svg>
            <svg y={HALF + 2} width="100%" height={HALF}>
              {columns.map(({ from, resolved }, index) => (
                <Bar key={from} x={place(index, columns.length, rtl)} y={-4} height={length(resolved) && length(resolved) + 4} className={`origin-top fill-resolved ${barWidth(columns.length)}`} />
              ))}
            </svg>
            <rect y={HALF} width="100%" height="2" className="fill-control" />
          </svg>
        </FlowReader>
        <svg className="col-start-2 row-start-3 mt-2 w-full overflow-visible fill-muted text-xs" height="16" aria-hidden="true">
          {labelled(columns.length).map((index, at, { length }) => (
            <text
              key={index}
              x={`${place(index, columns.length, rtl)}%`}
              y="12"
              // Many thin columns: the last date would stick out. The anchor follows the direction of the text by itself
              textAnchor={index === columns.length - 1 && columns.length > 14 ? "end" : "middle"}
              // Every other date where there is no room for five
              className={columns.length > 7 && (length - 1 - at) % 2 ? "hidden @lg:block" : undefined}
            >
              {formatDay(columns[index]!.to, locale)}
            </text>
          ))}
        </svg>
      </div>

      <details className="mt-4">
        <summary className="link w-fit text-sm">{t("table")}</summary>
        <div className="mt-3 max-h-96 overflow-y-auto rounded-md border border-line" tabIndex={0} role="region" aria-label={t("tableLabel")}>
          <Table columns={[{ label: t(weekly ? "week" : "day") }, { label: t("created"), className: "w-28" }, { label: t("resolved"), className: "w-28" }]}>
            {rows.map(({ label, created, resolved }) => (
              <Row key={label}>
                <Cell wide>{label}</Cell>
                <Cell label={t("created")}>{created}</Cell>
                <Cell label={t("resolved")}>{resolved}</Cell>
              </Row>
            ))}
          </Table>
        </div>
      </details>
    </>
  );
}

function Bar({ x, y, height, className }: { x: number; y: number; height: number; className: string }) {
  if (height === 0) return null;
  return <rect x={`${x}%`} y={y} height={height} rx="2" className={`bar [transform-box:fill-box] -translate-x-1/2 ${className}`} />;
}
