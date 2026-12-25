import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";
import { Arrival, isFirstVisit } from "@/components/arrival";
import { FailureMessage } from "@/components/failure-message";
import { NoEntityNotice } from "@/components/no-entity-notice";
import { Agenda } from "@/components/ticket/agenda";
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
import { Tabs } from "@/components/ui/tabs";
import { Time } from "@/components/ui/time";
import { Link } from "@/i18n/navigation";
import { agendaWeeks } from "@/lib/agenda";
import { api, type Calendar, type Entity, getMe, getRole, type Person, type Service, type TicketPage } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { formatNumber } from "@/lib/format";
import { neededDays } from "@/lib/needed";
import { extraFilters, forRequester, parseTicketQuery, ticketHref, ticketsApiPath, ticketsHref, ticketViews } from "@/lib/ticket-query";
import { servicesWith, SortMenu, Toolbar } from "./toolbar";

/** Of 20 tickets */
const AGENDA_PAGES = 10;

/** What the API puts in one file */
const EXPORT_ROWS = 10_000;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tickets");
  return { title: t("title") };
}

async function hasTickets(): Promise<boolean> {
  const tickets = await api<TicketPage>("/api/tickets");
  return tickets.ok && tickets.data.totalItems > 0;
}

export default async function TicketsPage({ searchParams }: PageProps<"/[locale]/tickets">) {
  const params = await searchParams;
  const parsed = parseTicketQuery(params);
  if (!parsed) notFound();
  const isRequester = (await getRole()) === "REQUESTER";
  const query = forRequester(parsed.agenda ? { ...parsed, page: 1 } : parsed, isRequester);
  const [me, tickets, services, entities, agents] = await Promise.all([
    getMe(),
    api<TicketPage>(ticketsApiPath(query)),
    api<Service[]>("/api/services"),
    // Requesters have nothing to choose: they only see their own entity
    isRequester ? null : api<Entity[]>("/api/entities"),
    isRequester ? null : api<Person[]>("/api/agents"),
  ]);
  if (!me.ok) return <FailureMessage failure={me.failure} />;

  const t = await getTranslations();
  const locale = await getLocale();
  // They keep the tickets they opened before they left their entity
  if (isRequester && !me.data.entity && !(await hasTickets())) {
    return (
      <>
        <PageHeader title={t("tickets.title")} />
        <NoEntityNotice />
      </>
    );
  }

  if (!tickets.ok) return <FailureMessage failure={tickets.failure} />;

  const { totalItems, totalPages } = tickets.data;
  let { items } = tickets.data;
  let calendar: Calendar | undefined;
  if (query.agenda) {
    // All of them on one page. shortcut: 200 tickets, let the API send larger pages when six weeks hold more
    const more = Array.from({ length: Math.min(totalPages, AGENDA_PAGES) - 1 }, (_, index) => api<TicketPage>(ticketsApiPath({ ...query, page: index + 2 })));
    const [saved, ...pages] = await Promise.all([api<Calendar>("/api/calendar"), ...more]);
    if (!saved.ok) return <FailureMessage failure={saved.failure} />;
    calendar = saved.data;
    for (const page of pages) {
      if (!page.ok) return <FailureMessage failure={page.failure} />;
      items = [...items, ...page.data.items];
    }
  }
  const extra = extraFilters(query, isRequester);
  const { view } = ticketViews(query, isRequester).find(({ current }) => current)!;
  return (
    <>
      <a href="#results" className="button sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-40 focus:px-4 focus:py-2">
        {t("ticketList.skip")}
      </a>
      <PageHeader
        title={t("tickets.title")}
        actions={
          isRequester ? (
            <ButtonLink href="/tickets/new" variant="primary" icon="plus">
              {t("nav.newTicket")}
            </ButtonLink>
          ) : (
            <>
              {totalItems > 0 && (
                // Not a <Link>: it is a file, which the router must neither prefetch nor open as a page
                <a href={`/${locale}${ticketsHref({ ...query, page: 1 }, "/tickets/export")}`} className="button-secondary">
                  <Icon name="download" />
                  {t("ticketList.export")}
                </a>
              )}
              <ButtonLink href="/tickets/new" icon="plus">
                {t("forCaller.open")}
              </ButtonLink>
            </>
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
        services={servicesWith(services.ok ? services.data : [], items, query)}
      />

      <div className="mb-1 flex min-h-9 flex-wrap items-center justify-between gap-x-4">
        {/* One element in every case, so that a screen reader says what a filter found */}
        <p id="results" tabIndex={-1} role="status" className="scroll-mt-20 rounded-sm text-sm text-muted">
          {t(query.agenda ? "agenda.count" : "tickets.count", { count: totalItems, n: formatNumber(totalItems, locale) })}
          {query.agenda && totalItems > items.length && ` ${t("agenda.limit", { n: formatNumber(items.length, locale) })}`}
          {!isRequester && totalItems > EXPORT_ROWS && ` ${t("ticketList.exportLimit", { n: formatNumber(EXPORT_ROWS, locale) })}`}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {!query.agenda && totalItems > 1 && <SortMenu query={query} />}
          <Tabs
            label={t("agenda.layout")}
            items={[
              { href: ticketsHref({ ...query, agenda: undefined, page: 1 }), label: t("agenda.list"), icon: "ticket", current: !query.agenda },
              { href: ticketsHref({ ...query, agenda: true, page: 1 }), label: t("agenda.title"), icon: "calendar", current: !!query.agenda },
            ]}
          />
        </div>
      </div>
      {calendar ? (
        <Agenda weeks={agendaWeeks(calendar, items, neededDays().min)} query={query} isRequester={isRequester} />
      ) : (
        <Arrival page="list" first={await isFirstVisit("list")}>
          <Panel flush>
            {items.length > 0 ? (
              <Table
                columns={[
                  // The subject comes first, so the others are few and share a cell
                  { label: t("tickets.subject") },
                  { label: t("ticketList.statusAndPriority"), className: "w-56 @4xl:w-60 @6xl:w-88" },
                  { label: t("ticketList.due"), className: "w-48 @6xl:w-68" },
                  { label: t("tickets.assignee"), className: "w-40 @4xl:w-48 @6xl:w-60" },
                ]}
              >
                {items.map((ticket, index) => (
                  <Row key={ticket.number}>
                    <Cell wide>
                      {/* Prefetching would ask the API for every ticket in the list */}
                      <Link href={ticketHref(ticket.number, query, items.slice(index + 1).map(({ number }) => number))} prefetch={false} className="font-semibold hover:text-accent hover:underline">
                        <ViewTransition name={`ticket-${ticket.number}`} share="subject" default="none">
                          <bdi className="inline-block">{ticket.subject}</bdi>
                        </ViewTransition>
                        <LinkPending />
                      </Link>
                      {/* Inline, so that a long name breaks instead of widening the cell */}
                      <p className="mt-0.5 text-sm text-muted">
                        <span className="me-3">{t("ticketList.number", { number: String(ticket.number) })}</span>{" "}
                        {isRequester ? (
                          <span className="me-3">{t(`categories.${ticket.category}`)}</span>
                        ) : (
                          <>
                            <span className="me-3">
                              <span className="sr-only">{t("tickets.requester")} </span>
                              <bdi>{ticket.requester.name}</bdi>
                            </span>{" "}
                            <bdi className="me-3">{entityName(ticket.entity, locale)}</bdi>
                          </>
                        )}{" "}
                        <span>
                          {t("ticketList.updated")} <Time value={ticket.updatedAt} />
                        </span>
                      </p>
                    </Cell>
                    <Cell>
                      <span className="flex min-h-6 flex-wrap items-center gap-x-4 gap-y-1 @6xl:grid @6xl:grid-cols-[minmax(0,1fr)_6rem]">
                        <StatusBadge status={ticket.status} />
                        <PriorityBadge priority={ticket.priority} />
                      </span>
                    </Cell>
                    <Cell>
                      <Due ticket={ticket} />
                    </Cell>
                    <Cell label={t("tickets.assignee")}>
                      {ticket.assignee ? (
                        <span className="inline-flex max-w-full items-center gap-2 align-middle text-sm">
                          <Avatar name={ticket.assignee.name} className="size-6 text-xs" />
                          <bdi className="min-w-0">{ticket.assignee.name}</bdi>
                        </span>
                      ) : (
                        <span className="align-middle text-sm text-muted">{t("tickets.nobody")}</span>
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
        </Arrival>
      )}
      {!calendar && <Pagination page={query.page} totalPages={totalPages} href={(page) => ticketsHref({ ...query, page })} />}
    </>
  );
}
