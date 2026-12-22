import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Form from "next/form";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DateTime } from "@/components/date-time";
import { FailureMessage } from "@/components/failure-message";
import { NoEntityNotice } from "@/components/no-entity-notice";
import { PriorityLabel, StatusLabel } from "@/components/ticket-labels";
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
  const title = <h1 className="me-auto text-3xl font-bold text-carbon">{t("tickets.title")}</h1>;
  if (isRequester && !me.data.entity) {
    return (
      <>
        {title}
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
  const newTicket = (
    <Link href="/tickets/new" className="button">
      {t("nav.newTicket")}
    </Link>
  );
  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        {title}
        {isRequester && newTicket}
      </div>

      <Form action={`/${locale}/tickets`} role="search" aria-label={t("tickets.filters")} className="mt-5 flex flex-wrap items-end gap-3">
        <Select name="status" label={t("tickets.status")} value={query.status}>
          <option value="">{t("tickets.all")}</option>
          {statusValues.map((status) => (
            <option key={status} value={status}>
              {t(`statuses.${status}`)}
            </option>
          ))}
        </Select>
        {!isRequester && (
          <Select name="entityId" label={t("tickets.entity")} value={query.entityId}>
            <option value="">{t("tickets.allEntities")}</option>
            {entities.data.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entityName(entity, locale)}
              </option>
            ))}
          </Select>
        )}
        <button className="button-secondary">{t("tickets.filter")}</button>
        {filtered && (
          <Link href="/tickets" className="py-2.5 text-carbon underline underline-offset-4">
            {t("tickets.clear")}
          </Link>
        )}
      </Form>

      {/* One element in every case, so that a screen reader says what a filter found */}
      <p role="status" className={items.length > 0 ? "mt-5 text-sm text-muted" : "mt-6 border border-line px-4 py-8 text-center"}>
        {items.length > 0
          ? t("tickets.count", { count: totalItems, n: formatNumber(totalItems, locale) })
          : totalItems > 0
            ? t("tickets.beyond")
            : t(filtered ? "tickets.noMatch" : isRequester ? "tickets.noneYet" : "tickets.none")}
      </p>
      {items.length === 0 && totalItems > 0 && (
        <Link href={ticketsHref({ ...query, page: 1 })} className="mt-3 inline-block text-carbon underline underline-offset-4">
          {t("tickets.firstPage")}
        </Link>
      )}
      {items.length > 0 && (
        <>
          {/* The roles keep it a table for screen readers when CSS stacks the cells */}
          <table role="table" className="data-table mt-1">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" className="w-18">{t("tickets.number")}</th>
                <th role="columnheader">{t("tickets.subject")}</th>
                <th role="columnheader" className="w-36">{t("tickets.status")}</th>
                <th role="columnheader" className="w-24">{t("tickets.priority")}</th>
                {!isRequester && <th role="columnheader" className="w-38">{t("tickets.entity")}</th>}
                <th role="columnheader" className="w-34">{t("tickets.assignee")}</th>
                <th role="columnheader" className="w-32">{t("tickets.updated")}</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {items.map((ticket) => (
                <tr key={ticket.number} role="row">
                  <td role="cell" data-label={t("tickets.number")}>
                    {ticket.number}
                  </td>
                  <td role="cell" className="max-lg:basis-full">
                    <Link href={`/tickets/${ticket.number}`} className="font-semibold text-carbon underline underline-offset-4">
                      <bdi>{ticket.subject}</bdi>
                    </Link>
                  </td>
                  <td role="cell" data-label={t("tickets.status")}>
                    <StatusLabel status={ticket.status} />
                  </td>
                  <td role="cell" data-label={t("tickets.priority")}>
                    <PriorityLabel priority={ticket.priority} />
                  </td>
                  {!isRequester && (
                    <td role="cell" data-label={t("tickets.entity")}>
                      {entityName(ticket.entity, locale)}
                    </td>
                  )}
                  <td role="cell" data-label={t("tickets.assignee")}>
                    {ticket.assignee ? <bdi>{ticket.assignee.name}</bdi> : t("tickets.nobody")}
                  </td>
                  <td role="cell" data-label={t("tickets.updated")}>
                    <DateTime value={ticket.updatedAt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {totalPages > 1 && (
            <nav aria-label={t("tickets.pages")} className="mt-5 flex flex-wrap items-center gap-4">
              {query.page > 1 && (
                <Link href={ticketsHref({ ...query, page: query.page - 1 })} className="button-secondary">
                  {t("tickets.previous")}
                </Link>
              )}
              <span>
                {t("tickets.page", { page: formatNumber(query.page, locale), total: formatNumber(totalPages, locale) })}
              </span>
              {query.page < totalPages && (
                <Link href={ticketsHref({ ...query, page: query.page + 1 })} className="button-secondary">
                  {t("tickets.next")}
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </>
  );
}

function Select({ name, label, value, children }: { name: string; label: string; value?: string; children: ReactNode }) {
  return (
    <label className="max-w-full font-semibold">
      {label}
      {/* key: the choice follows the address, also after "clear" or the back button */}
      <select key={value} name={name} defaultValue={value ?? ""} className="field font-normal">
        {children}
      </select>
    </label>
  );
}
