import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, FormDetails, SubmitButton, TextField } from "@/components/form";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { api, type Entity, getMe } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { isolate } from "@/lib/format";
import { saveEntity } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("entities");
  return { title: t("title") };
}

export default async function EntitiesPage() {
  const me = await getMe();
  if (!me.ok) return <FailureMessage failure={me.failure} />;
  // The API lets every role read the entities, for the names on tickets
  if (me.data.role !== "ADMIN") return <FailureMessage failure="forbidden" />;
  const entities = await api<Entity[]>("/api/entities");
  if (!entities.ok) return <FailureMessage failure={entities.failure} />;

  const t = await getTranslations("entities");
  const locale = await getLocale();
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />

      <Panel title={t("new")}>
        <ActionForm action={saveEntity.bind(null, null)} done={t("added")}>
          <EntityFields />
          <SubmitButton>{t("add")}</SubmitButton>
        </ActionForm>
      </Panel>

      <Panel flush className="mt-6">
        {entities.data.length === 0 ? (
          <EmptyState icon="building" title={t("none")} />
        ) : (
          <ul>
            {entities.data.map((entity) => (
              <li key={entity.id} className="border-b border-line px-5 py-3 last:border-0">
                <div className="grid gap-x-6 [overflow-wrap:anywhere] md:grid-cols-3">
                  <span lang="fr" dir="ltr">
                    {entity.nameFr}
                  </span>
                  <span lang="ar" dir="rtl">
                    {entity.nameAr}
                  </span>
                  <span lang="en" dir="ltr">
                    {entity.nameEn}
                  </span>
                </div>
                <ActionForm action={saveEntity.bind(null, entity.id)} done={t("saved")} className="mt-1">
                  <FormDetails
                    summary={t("edit", { name: isolate(entityName(entity, locale)) })}
                    className="text-accent [overflow-wrap:anywhere]"
                  >
                    <EntityFields entity={entity} />
                    <SubmitButton className="button-secondary">{t("save")}</SubmitButton>
                  </FormDetails>
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

function EntityFields({ entity }: { entity?: Entity }) {
  const t = useTranslations("entities");
  return (
    <div className="mb-3 grid items-end gap-3 md:grid-cols-3">
      <TextField name="nameFr" label={t("nameFr")} value={entity?.nameFr} lang="fr" />
      <TextField name="nameAr" label={t("nameAr")} value={entity?.nameAr} lang="ar" />
      <TextField name="nameEn" label={t("nameEn")} value={entity?.nameEn} lang="en" />
    </div>
  );
}
