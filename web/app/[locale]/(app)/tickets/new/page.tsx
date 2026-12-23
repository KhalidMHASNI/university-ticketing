import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SelectField, SubmitButton, TextField } from "@/components/form";
import { NoEntityNotice } from "@/components/no-entity-notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { getMe } from "@/lib/api";
import { categoryValues, priorityValues } from "@/lib/api-schema";
import { entityName } from "@/lib/entity-name";
import { createTicket } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("newTicket");
  return { title: t("title") };
}

export default async function NewTicketPage({ searchParams }: PageProps<"/[locale]/tickets/new">) {
  const me = await getMe();
  if (!me.ok) return <FailureMessage failure={me.failure} />;
  if (me.data.role !== "REQUESTER") return <FailureMessage failure="forbidden" />;

  const t = await getTranslations();
  const { entity } = me.data;
  // A help article links here with its category
  const { category } = await searchParams;
  return (
    <>
      <PageHeader
        title={t("newTicket.title")}
        trail={[{ href: "/tickets", label: t("tickets.title") }]}
        description={entity && t("newTicket.for", { entity: entityName(entity, await getLocale()) })}
      />
      {!entity ? (
        <NoEntityNotice />
      ) : (
        <Panel className="max-w-3xl">
          <ActionForm action={createTicket} className="grid gap-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <SelectField
                name="category"
                label={t("tickets.category")}
                required
                value={categoryValues.find((value) => value === category)}
                options={[
                  { value: "", label: t("newTicket.choose") },
                  ...categoryValues.map((value) => ({ value, label: t(`categories.${value}`) })),
                ]}
              />
              <SelectField
                name="priority"
                label={t("tickets.priority")}
                required
                value="NORMAL"
                options={priorityValues.map((value) => ({ value, label: t(`priorities.${value}`) }))}
              />
            </div>
            <TextField name="subject" label={t("tickets.subject")} hint={t("newTicket.subjectHint")} />
            <TextField
              name="description"
              label={t("newTicket.description")}
              hint={t("newTicket.descriptionHint")}
              rows={9}
            />
            <div>
              <SubmitButton>{t("newTicket.submit")}</SubmitButton>
            </div>
          </ActionForm>
        </Panel>
      )}
    </>
  );
}
