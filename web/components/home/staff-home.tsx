import { useLocale, useTranslations } from "next-intl";
import { Figures } from "@/components/figures";
import { Part } from "@/components/part";
import { FlowChart } from "@/components/stats/flow-chart";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkPending } from "@/components/ui/link-pending";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { Link } from "@/i18n/navigation";
import { formatNumber } from "@/lib/format";
import { type StaffData, views } from "@/lib/home";
import { Setup } from "./setup";
import { TicketList } from "./ticket-list";

const fields = [
  { view: "overdue", lamp: "danger" },
  { view: "unassigned", lamp: "accent" },
  { view: "assignedToMe", lamp: "accent" },
  { view: "waiting", lamp: "warning" },
] as const;

/** Of each list; the page of tickets has the rest */
const SHOWN = 6;

export function StaffHome({ attention, needed, due, stats, setup, unused }: StaffData) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const ready = setup?.entities && setup.people && setup.calendar;
  const firstSteps = setup && !ready && <Setup done={setup} />;
  if (firstSteps && unused) return firstSteps;
  return (
    <div className="grid gap-6">
      {firstSteps}
      {setup && ready && setup.unattached > 0 && (
        <Notice tone="info" title={t("unattached", { count: setup.unattached, n: formatNumber(setup.unattached, locale) })}>
          <Link href="/admin/users" className="font-semibold underline underline-offset-4">
            {t("attach")}
          </Link>
        </Notice>
      )}

      <Figures
        label={t("attention.label")}
        items={fields.map(({ view, lamp }) => {
          const count = attention[view];
          return {
            label: t(`attention.${view}.label`),
            value: count === null ? "–" : formatNumber(count, locale),
            text: count === null ? t("attention.unavailable") : t(`attention.${view}.${count === 0 ? "none" : "text"}`),
            href: `/tickets?${views[view]}`,
            lamp: count ? lamp : "off",
          };
        })}
      />

      <Part result={needed}>
        {({ items, totalItems }) =>
          items.length > 0 && (
            <Panel
              flush
              title={t("needed.title")}
              description={t("needed.text")}
              actions={
                totalItems > SHOWN && (
                  <Link href={`/tickets?${views.neededBeforeDue}`} className="link py-1 text-sm">
                    {t("needed.all", { count: totalItems, n: formatNumber(totalItems, locale) })}
                    <LinkPending />
                  </Link>
                )
              }
            >
              <TicketList tickets={items.slice(0, SHOWN)} withEntity />
            </Panel>
          )
        }
      </Part>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel flush title={t("due.title")} description={t("due.text")}>
          <Part result={due}>
            {(tickets) =>
              tickets.length === 0 ? (
                <EmptyState icon="check" title={t("due.none")} />
              ) : (
                <TicketList tickets={tickets.slice(0, SHOWN)} withEntity />
              )
            }
          </Part>
        </Panel>
        <Panel
          title={t("trend.title")}
          actions={
            <Link href="/stats" className="link py-1 text-sm">
              {t("trend.all")}
              <LinkPending />
            </Link>
          }
        >
          <Part result={stats}>{({ perDay }) => <FlowChart days={perDay} />}</Part>
        </Panel>
      </div>
    </div>
  );
}
