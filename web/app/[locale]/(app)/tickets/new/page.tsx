import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { FailureMessage } from "@/components/failure-message";
import { TextField } from "@/components/form";
import { TicketList } from "@/components/home/ticket-list";
import { NoEntityNotice } from "@/components/no-entity-notice";
import { NewTicketForm } from "@/components/ticket/new-ticket-form";
import { NAME_LENGTH, RequesterSearch } from "@/components/ticket/requester-search";
import { ServiceFields } from "@/components/ticket/service-fields";
import { ServiceTiles } from "@/components/ticket/service-tiles";
import { Suggestions } from "@/components/ticket/suggestions";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Link } from "@/i18n/navigation";
import { api, getMe, type Requester, type RequesterDetail, type Service } from "@/lib/api";
import { categoryValues } from "@/lib/api-schema";
import { entityName } from "@/lib/entity-name";
import { isUuid } from "@/lib/form";
import { isolate } from "@/lib/format";
import { neededDays } from "@/lib/needed";
import { localService, NO_SERVICE } from "@/lib/services";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("newTicket");
  return { title: t("title") };
}

export default async function NewTicketPage({ searchParams }: PageProps<"/[locale]/tickets/new">) {
  const me = await getMe();
  if (!me.ok) return <FailureMessage failure={me.failure} />;

  const t = await getTranslations();
  const locale = await getLocale();
  const isStaff = me.data.role !== "REQUESTER";
  const { service: asked, category: named, for: requesterId, name } = await searchParams;
  // A help article links here with its category
  const category = categoryValues.find((value) => value === named);

  // Agents have no tickets of their own: theirs is for somebody on the phone, who comes first
  let caller: RequesterDetail | undefined;
  if (isStaff) {
    const title = <PageHeader title={t("newTicket.title")} trail={[{ href: "/tickets", label: t("tickets.title") }]} description={t("forCaller.intro")} />;
    if (typeof requesterId !== "string" || !isUuid(requesterId)) {
      const typed = typeof name === "string" ? name.trim().slice(0, NAME_LENGTH) : "";
      const found = typed ? await api<Requester[]>(`/api/requesters?${new URLSearchParams({ q: typed })}`) : null;
      if (found && !found.ok) return <FailureMessage failure={found.failure} />;
      return (
        <>
          {title}
          <RequesterSearch name={typed} found={found && found.data} category={category} />
        </>
      );
    }
    const answer = await api<RequesterDetail>(`/api/requesters/${requesterId}`);
    if (!answer.ok && answer.failure === "notFound") {
      return (
        <>
          {title}
          <Notice tone="warning" role="alert" title={t("forCaller.gone")} className="mb-6">
            {t("forCaller.goneText")}
          </Notice>
          <RequesterSearch name="" found={null} category={category} />
        </>
      );
    }
    if (!answer.ok) return <FailureMessage failure={answer.failure} />;
    caller = answer.data;
  }

  const entity = caller?.entity ?? me.data.entity;
  const header = (
    <PageHeader
      title={t("newTicket.title")}
      trail={[{ href: "/tickets", label: t("tickets.title") }]}
      description={
        caller ? (
          <>
            {t("forCaller.for", { name: isolate(caller.name), entity: entityName(caller.entity, locale) })}{" "}
            <Link href="/tickets/new" className="link whitespace-nowrap">
              {t("forCaller.change")}
            </Link>
          </>
        ) : (
          entity && t("newTicket.for", { entity: entityName(entity, locale) })
        )
      }
    />
  );
  if (!entity) {
    return (
      <>
        {header}
        <NoEntityNotice />
      </>
    );
  }

  const openTickets = caller && !asked && caller.openTickets.length > 0 && (
    <Panel flush className="mb-8" title={t("forCaller.openTickets")} description={t("forCaller.openTicketsText")}>
      <TicketList tickets={caller.openTickets} />
    </Panel>
  );
  const answer = await api<Service[]>("/api/services");
  const services = answer.ok ? answer.data.map((service) => localService(service, locale)) : [];
  const isChosen = asked ? asked === NO_SERVICE || services.some(({ id }) => id === asked) : category !== undefined;
  // Without a catalogue there is nothing to choose, and the form does without
  if (!isChosen && services.length > 0) {
    return (
      <>
        {header}
        {openTickets}
        <ServiceTiles services={services} gone={Boolean(asked)} requesterId={caller?.id} />
      </>
    );
  }
  return (
    <>
      {header}
      {openTickets}
      <Panel className="max-w-5xl">
        <NewTicketForm>
          {caller && <input type="hidden" name="requesterId" value={caller.id} />}
          <ServiceFields services={services} serviceId={services.find(({ id }) => id === asked)?.id} category={category}>
            <Suggestions>
              <TextField name="subject" label={t("tickets.subject")} hint={t("newTicket.subjectHint")} />
            </Suggestions>
          </ServiceFields>
          <div className="max-w-xl">
            <TextField name="neededOn" type="date" label={t("needed.label")} hint={t("needed.hint")} required={false} {...neededDays()} />
          </div>
        </NewTicketForm>
      </Panel>
    </>
  );
}
