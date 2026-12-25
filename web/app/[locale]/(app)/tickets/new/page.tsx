import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { FailureMessage } from "@/components/failure-message";
import { TextField } from "@/components/form";
import { NoEntityNotice } from "@/components/no-entity-notice";
import { NewTicketForm } from "@/components/ticket/new-ticket-form";
import { ServiceFields } from "@/components/ticket/service-fields";
import { ServiceTiles } from "@/components/ticket/service-tiles";
import { Suggestions } from "@/components/ticket/suggestions";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { api, getMe, type Service } from "@/lib/api";
import { categoryValues } from "@/lib/api-schema";
import { entityName } from "@/lib/entity-name";
import { neededDays } from "@/lib/needed";
import { localService, NO_SERVICE } from "@/lib/services";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("newTicket");
  return { title: t("title") };
}

export default async function NewTicketPage({ searchParams }: PageProps<"/[locale]/tickets/new">) {
  const me = await getMe();
  if (!me.ok) return <FailureMessage failure={me.failure} />;
  if (me.data.role !== "REQUESTER") return <FailureMessage failure="forbidden" />;

  const t = await getTranslations();
  const locale = await getLocale();
  const { entity } = me.data;
  const header = (
    <PageHeader
      title={t("newTicket.title")}
      trail={[{ href: "/tickets", label: t("tickets.title") }]}
      description={entity && t("newTicket.for", { entity: entityName(entity, locale) })}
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

  const { service: asked, category: named } = await searchParams;
  // A help article links here with its category
  const category = categoryValues.find((value) => value === named);
  const answer = await api<Service[]>("/api/services");
  const services = answer.ok ? answer.data.map((service) => localService(service, locale)) : [];
  const isChosen = asked ? asked === NO_SERVICE || services.some(({ id }) => id === asked) : category !== undefined;
  // Without a catalogue there is nothing to choose, and the form does without
  if (!isChosen && services.length > 0) {
    return (
      <>
        {header}
        <ServiceTiles services={services} gone={Boolean(asked)} />
      </>
    );
  }
  return (
    <>
      {header}
      <Panel className="max-w-5xl">
        <NewTicketForm>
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
