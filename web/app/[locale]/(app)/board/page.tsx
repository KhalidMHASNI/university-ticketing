import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { FailureMessage } from "@/components/failure-message";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { api, type Entity, getMe, getRole, type Person, type Service, type Status, type TicketPage } from "@/lib/api";
import { statusValues } from "@/lib/api-schema";
import type { Column } from "@/lib/board";
import { forRequester, parseTicketQuery, type TicketQuery, ticketsApiPath, ticketsHref } from "@/lib/ticket-query";
import { servicesWith, Toolbar } from "../tickets/toolbar";
import { Board } from "./board";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("board") };
}

/** Of the 20 that the API gives: each card costs time on a slow PC, and the list of the column has them all. */
const CARDS = 15;

/** Open tickets by due date. For the others it has passed, and what matters is what was done last. */
const isDone = (status: Status) => status === "RESOLVED" || status === "CLOSED";

export default async function BoardPage({ searchParams }: PageProps<"/[locale]/board">) {
  const parsed = parseTicketQuery(await searchParams);
  if (!parsed) notFound();
  // The API would answer with the tickets of their entity, but none of the moves
  if ((await getRole()) === "REQUESTER") notFound();

  // The columns are the status, each with its first page in a set order
  const query: TicketQuery = { ...forRequester(parsed, false), status: undefined, sort: undefined, page: 1 };
  const [me, entities, agents, services, ...pages] = await Promise.all([
    getMe(),
    api<Entity[]>("/api/entities"),
    api<Person[]>("/api/agents"),
    api<Service[]>("/api/services"),
    ...statusValues.map((status) => api<TicketPage>(ticketsApiPath({ ...query, status, sort: isDone(status) ? undefined : "DUE" }))),
  ]);
  if (!me.ok) return <FailureMessage failure={me.failure} />;
  const columns: Column[] = [];
  for (const [index, page] of pages.entries()) {
    if (!page.ok) return <FailureMessage failure={page.failure} />;
    columns.push({ status: statusValues[index]!, cards: page.data.items.slice(0, CARDS), total: page.data.totalItems });
  }

  const t = await getTranslations();
  return (
    <>
      <PageHeader
        title={t("nav.board")}
        description={t("board.description")}
        actions={<ButtonLink href={ticketsHref(query)}>{t("board.list")}</ButtonLink>}
      />
      <Toolbar
        path="/board"
        query={query}
        user={me.data}
        entities={entities.ok ? entities.data : []}
        agents={agents.ok ? agents.data : []}
        services={servicesWith(services.ok ? services.data : [], columns.flatMap(({ cards }) => cards), query)}
      />
      <Board
        columns={columns}
        hrefs={Object.fromEntries(statusValues.map((status) => [status, ticketsHref({ ...query, status })])) as Record<Status, string>}
      />
    </>
  );
}
