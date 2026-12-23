import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { FailureMessage } from "@/components/failure-message";
import { NoEntityNotice } from "@/components/no-entity-notice";
import { Avatar } from "@/components/ui/avatar";
import { PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Due } from "@/components/ui/due";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkPending } from "@/components/ui/link-pending";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Panel } from "@/components/ui/panel";
import { Cell, Row, Table } from "@/components/ui/table";
import { Time } from "@/components/ui/time";
import { Link } from "@/i18n/navigation";
import { api, type Entity, getMe, type Person, type TicketPage } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { formatNumber } from "@/lib/format";
import { extraFilters, forRequester, parseTicketQuery, ticketsApiPath, ticketsHref, ticketViews } from "@/lib/ticket-query";
import { Toolbar } from "./toolbar";

/** What the API puts in one file */
const EXPORT_ROWS = 10_000;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tickets");
  return { title: t("title") };
}

export default async function TicketsPage({ searchParams }: PageProps<"/[locale]/tickets">) {
  const params = await searchParams;
  const parsed = parseTicketQuery(params);
  if (!parsed) notFound();
  const me = await getMe();
  if (!me.ok) return <FailureMessage failure={me.failure} />;

  const t = await getTranslations();
  const locale = await getLocale();
  const isRequester = me.data.role === "REQUESTER";
  if (isRequester && !me.data.entity) {
    return (
      <>
        <PageHeader title={t("tickets.title")} />
        <NoEntityNotice />
      </>
    );
  }

  const query = forRequester(parsed, isRequester);
  const [tickets, entities, agents] = await Promise.all([
    api<TicketPage>(ticketsApiPath(query)),
    // Requesters have nothing to choose: they only see their own entity
    isRequester ? null : api<Entity[]>("/api/entities"),
    isRequester ? null : api<Person[]>("/api/agents"),
  ]);
  if (!tickets.ok) return <FailureMessage failure={tickets.failure} />;

  const { items, totalItems, totalPages } = tickets.data;
  const extra = extraFilters(query, isRequester);
  const { view } = ticketViews(query, isRequester).find(({ current }) => current)!;
  return (
    <>
      <PageHeader
        title={t("tickets.title")}
        actions={
          isRequester ? (
            <ButtonLink href="/tickets/new" variant="primary" icon="plus">
              {t("nav.newTicket")}
            </ButtonLink>
          ) : (
            totalItems > 0 && (
              // Not a <Link>: it is a file, which the router must neither prefetch nor open as a page
              <a href={`/${locale}${ticketsHref({ ...query, page: 1 }, "/tickets/export")}`} className="button-secondary">
                <Icon name="download" />
                {t("ticketList.export")}
              </a>
            )
          )
        }
      />

      {params.export === "failed" && (
        <Notice tone="danger" role="alert" title={t("ticketList.exportFailed")} className="mb-4">
          {t("ticketList.exportFailedText")}
        </Notice>
      )}
      <Toolbar
        query={query}
        user={me.data}
        // Without the names one can still search and sort
        entities={entities?.ok ? entities.data : []}
        agents={agents?.ok ? agents.data : []}
      />

      {/* One element in every case, so that a screen reader says what a filter found */}
      <p role="status" className="mb-2 text-sm text-muted">
        {t("tickets.count", { count: totalItems, n: formatNumber(totalItems, locale) })}
        {!isRequester && totalItems > EXPORT_ROWS && ` ${t("ticketList.exportLimit", { n: formatNumber(EXPORT_ROWS, locale) })}`}
      </p>
      <Panel flush>
        {items.length > 0 ? (
          <Table
            columns={[
              { label: t("tickets.number"), className: "w-20" },
              { label: t("tickets.subject") },
              { label: t("tickets.status"), className: "w-58" },
              { label: t("tickets.priority"), className: "w-28" },
              { label: t("ticketList.due"), className: "w-40" },
              { label: t("tickets.assignee"), className: "w-44" },
            ]}
          >
            {items.map((ticket) => (
              <Row key={ticket.number}>
                <Cell label={t("tickets.number")} className="text-muted">
                  {ticket.number}
                </Cell>
                <Cell wide>
                  <Link href={`/tickets/${ticket.number}`} className="font-semibold hover:text-accent hover:underline">
                    <bdi>{ticket.subject}</bdi>
                    <LinkPending />
                  </Link>
                  <span className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted">
                    <span>{isRequester ? t(`categories.${ticket.category}`) : <bdi>{entityName(ticket.entity, locale)}</bdi>}</span>
                    <span>
                      {t("ticketList.updated")} <Time value={ticket.updatedAt} />
                    </span>
                  </span>
                </Cell>
                <Cell>
                  <StatusBadge status={ticket.status} />
                </Cell>
                <Cell>
                  <PriorityBadge priority={ticket.priority} />
                </Cell>
                <Cell>
                  <Due ticket={ticket} />
                </Cell>
                <Cell label={t("tickets.assignee")}>
                  {ticket.assignee ? (
                    <span className="inline-flex max-w-full items-center gap-2">
                      <Avatar name={ticket.assignee.name} className="size-6 text-xs" />
                      <bdi className="min-w-0">{ticket.assignee.name}</bdi>
                    </span>
                  ) : (
                    <span className="text-muted">{t("tickets.nobody")}</span>
                  )}
                </Cell>
              </Row>
            ))}
          </Table>
        ) : totalItems > 0 ? (
          <EmptyState title={t("tickets.beyond")}>
            <ButtonLink href={ticketsHref({ ...query, page: 1 })}>{t("tickets.firstPage")}</ButtonLink>
          </EmptyState>
        ) : extra.length > 0 ? (
          <EmptyState icon="search" title={t("tickets.noMatch")} text={t("ticketList.noMatchText")}>
            <ButtonLink href={ticketsHref({ ...query, ...Object.fromEntries(extra.map((name) => [name, undefined])), page: 1 })}>
              {t("tickets.clear")}
            </ButtonLink>
          </EmptyState>
        ) : (
          <EmptyState
            icon={view === "overdue" || view === "unassigned" || view === "waitingForMe" ? "check" : "ticket"}
            title={t(`ticketList.empty.${view}.title`)}
            text={t(`ticketList.empty.${view}.text`)}
          />
        )}
      </Panel>
      <Pagination page={query.page} totalPages={totalPages} href={(page) => ticketsHref({ ...query, page })} />
    </>
  );
}
