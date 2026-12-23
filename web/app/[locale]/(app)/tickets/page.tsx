import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Form from "next/form";
import { notFound } from "next/navigation";
import { FailureMessage } from "@/components/failure-message";
import { NoEntityNotice } from "@/components/no-entity-notice";
import { Avatar } from "@/components/ui/avatar";
import { PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { LinkPending } from "@/components/ui/link-pending";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Panel } from "@/components/ui/panel";
import { Cell, Row, Table } from "@/components/ui/table";
import { Time } from "@/components/ui/time";
import { Link } from "@/i18n/navigation";
import { api, type Entity, getMe, type TicketPage } from "@/lib/api";
import { statusValues } from "@/lib/api-schema";
import { entityName } from "@/lib/entity-name";
import { formatNumber } from "@/lib/format";
import { parseTicketQuery, ticketsApiPath, ticketsHref } from "@/lib/ticket-query";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tickets");
  return { title: t("title") };
}

export default async function TicketsPage({ searchParams }: PageProps<"/[locale]/tickets">) {
  const query = parseTicketQuery(await searchParams);
  if (!query) notFound();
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

  const [tickets, entities] = await Promise.all([
    api<TicketPage>(ticketsApiPath(query)),
    // Requesters have nothing to choose: they only see their own entity
    isRequester ? { ok: true as const, data: [] } : api<Entity[]>("/api/entities"),
  ]);
  if (!tickets.ok) return <FailureMessage failure={tickets.failure} />;
  if (!entities.ok) return <FailureMessage failure={entities.failure} />;

  const { items, totalItems, totalPages } = tickets.data;
  const filtered = Boolean(query.status || (query.entityId && !isRequester));
  return (
    <>
      <PageHeader
        title={t("tickets.title")}
        actions={
          isRequester && (
            <ButtonLink href="/tickets/new" variant="primary" icon="plus">
              {t("nav.newTicket")}
            </ButtonLink>
          )
        }
      />

      <Form action={`/${locale}/tickets`} role="search" aria-label={t("tickets.filters")} className="mb-4 flex flex-wrap items-end gap-3">
        <Select name="status" label={t("tickets.status")} defaultValue={query.status}>
          <option value="">{t("tickets.all")}</option>
          {statusValues.map((status) => (
            <option key={status} value={status}>
              {t(`statuses.${status}`)}
            </option>
          ))}
        </Select>
        {!isRequester && (
          <Select name="entityId" label={t("tickets.entity")} defaultValue={query.entityId}>
            <option value="">{t("tickets.allEntities")}</option>
            {entities.data.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entityName(entity, locale)}
              </option>
            ))}
          </Select>
        )}
        <button className="button-secondary">
          <Icon name="filter" />
          {t("tickets.filter")}
        </button>
        {filtered && (
          <ButtonLink href="/tickets" variant="quiet" icon="close">
            {t("tickets.clear")}
          </ButtonLink>
        )}
      </Form>

      {/* One element in every case, so that a screen reader says what a filter found */}
      <p role="status" className="mb-2 text-sm text-muted">
        {items.length > 0
          ? t("tickets.count", { count: totalItems, n: formatNumber(totalItems, locale) })
          : totalItems > 0
            ? t("tickets.beyond")
            : t(filtered ? "tickets.noMatch" : isRequester ? "tickets.noneYet" : "tickets.none")}
      </p>
      <Panel flush>
        {items.length === 0 ? (
          <EmptyState icon={filtered ? "search" : "ticket"} title={t(filtered ? "tickets.noMatch" : "tickets.none")}>
            {totalItems > 0 && (
              <ButtonLink href={ticketsHref({ ...query, page: 1 })}>{t("tickets.firstPage")}</ButtonLink>
            )}
          </EmptyState>
        ) : (
          <Table
            columns={[
              { label: t("tickets.number"), className: "w-20" },
              { label: t("tickets.subject") },
              { label: t("tickets.status"), className: "w-60" },
              { label: t("tickets.priority"), className: "w-28" },
              ...(isRequester ? [] : [{ label: t("tickets.entity"), className: "w-48" }]),
              { label: t("tickets.assignee"), className: "w-44" },
              { label: t("tickets.updated"), className: "w-36" },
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
                </Cell>
                <Cell>
                  <StatusBadge status={ticket.status} />
                </Cell>
                <Cell>
                  <PriorityBadge priority={ticket.priority} />
                </Cell>
                {!isRequester && <Cell label={t("tickets.entity")}>{entityName(ticket.entity, locale)}</Cell>}
                <Cell label={t("tickets.assignee")}>
                  {ticket.assignee ? (
                    <span className="inline-flex items-center gap-2">
                      <Avatar name={ticket.assignee.name} className="size-6 text-xs" />
                      <bdi>{ticket.assignee.name}</bdi>
                    </span>
                  ) : (
                    <span className="text-muted">{t("tickets.nobody")}</span>
                  )}
                </Cell>
                <Cell label={t("tickets.updated")} className="text-muted">
                  <Time value={ticket.updatedAt} />
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
      <Pagination page={query.page} totalPages={totalPages} href={(page) => ticketsHref({ ...query, page })} />
    </>
  );
}
