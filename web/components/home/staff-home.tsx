import { useLocale, useTranslations } from "next-intl";
import { Part } from "@/components/part";
import { FlowChart } from "@/components/stats/flow-chart";
import { Due } from "@/components/ui/due";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkPending } from "@/components/ui/link-pending";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { Rolling } from "@/components/ui/rolling";
import { Link } from "@/i18n/navigation";
import type { Ticket } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { type StaffData, views } from "@/lib/home";
import { Setup } from "./setup";
import { TicketList } from "./ticket-list";

/** Of each list; the page of tickets has the rest */
const SHOWN = 6;

export function StaffHome({ attention, needed, due, stats, setup, unused }: StaffData) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const ready = setup?.entities && setup.people && setup.calendar;
  const firstSteps = setup && !ready && <Setup done={setup} />;
  if (firstSteps && unused) return firstSteps;
  return (
    <div className="grid gap-5">
      {firstSteps}
      {setup && ready && setup.unattached > 0 && (
        <Notice tone="info" title={t("unattached", { count: setup.unattached, n: formatNumber(setup.unattached, locale) })}>
          <Link href="/admin/users" className="font-semibold underline underline-offset-4">
            {t("attach")}
          </Link>
        </Notice>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Lead overdue={attention.overdue} next={due.ok ? due.data[0] : undefined} />
        <ul aria-label={t("attention.label")} className="panel grid content-stretch divide-y divide-line overflow-hidden">
          {(["unassigned", "assignedToMe", "waiting"] as const).map((view) => {
            const count = attention[view];
            return (
              <li key={view} className="group arrive relative flex items-center gap-5 px-5 py-4 transition-colors hover:bg-hover sm:px-6">
                <p className={`min-w-[2ch] font-display text-4xl font-bold ${count ? "" : "text-muted"}`}>{count === null ? "–" : <Rolling>{formatNumber(count, locale)}</Rolling>}</p>
                <div className="min-w-0 grow">
                  <Link
                    href={`/tickets?${views[view]}`}
                    className="font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent"
                  >
                    {t(`attention.${view}.label`)}
                    <LinkPending />
                  </Link>
                  <p className="text-sm text-muted">{count === null ? t("attention.unavailable") : t(`attention.${view}.${count === 0 ? "none" : "text"}`)}</p>
                </div>
                <Icon name="next" className="size-5 text-muted transition-[translate] group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
              </li>
            );
          })}
        </ul>
      </div>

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
              <TicketList tickets={items.slice(0, SHOWN)} forStaff />
            </Panel>
          )
        }
      </Part>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel
          flush
          title={t("due.title")}
          description={t("due.text")}
          actions={
            <Link href="/tickets?sort=DUE" className="link py-1 text-sm">
              {t("requester.all")}
              <LinkPending />
            </Link>
          }
        >
          <Part result={due}>
            {(tickets) => (tickets.length === 0 ? <EmptyState icon="check" title={t("due.none")} /> : <TicketList tickets={tickets.slice(0, SHOWN)} forStaff />)}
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

/** What is late, larger than anything else, and the one ticket to begin with. */
function Lead({ overdue, next }: { overdue: number | null; next?: Ticket }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  return (
    <section className="stage arrive relative flex min-h-72 flex-col justify-between gap-8 overflow-hidden rounded-lg p-6 sm:p-8">
      <h2 className="text-2xl sm:text-3xl">
        {overdue === 0 ? (
          <>
            {t("lead.none")}
            <span className="mt-2 block font-sans text-base font-normal tracking-normal text-muted">{t("lead.noneText")}</span>
          </>
        ) : (
          <Link href={`/tickets?${views.overdue}`} className="group inline-flex flex-wrap items-end gap-x-4 gap-y-2 rounded-sm">
            <span className="text-7xl font-bold sm:text-8xl">{overdue === null ? "–" : <Rolling>{formatNumber(overdue, locale)}</Rolling>}</span>
            <span className="pb-4.5 decoration-2 sm:pb-5.5 underline-offset-6 group-hover:underline">{overdue === null ? t("attention.overdue.label") : t("lead.overdue", { count: overdue })}</span>
            <LinkPending />
          </Link>
        )}
      </h2>
      {next ? (
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 -mx-6 -mb-6 border-t border-line bg-stage/85 px-6 py-5 sm:-mx-8 sm:-mb-8 sm:px-8">
          <div className="min-w-0 basis-64 grow">
            <p className="text-sm text-muted">{t("lead.next")}</p>
            {/* As wide as its text: its end is cut in its own direction, and it stays on the side of the page */}
            <p dir="auto" className="mt-0.5 w-fit max-w-full truncate text-lg font-semibold">
              <bdi>{next.subject}</bdi>
            </p>
            <Due ticket={next} />
          </div>
          <Link href={`/tickets/${next.number}`} prefetch={false} className="button-spark">
            {t("lead.open")}
            <LinkPending />
          </Link>
        </div>
      ) : (
        <p className="text-muted">{t("lead.empty")}</p>
      )}
    </section>
  );
}
