import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, FormDetails, SubmitButton, TextField, VersionField } from "@/components/form";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { routing } from "@/i18n/routing";
import { adminApi } from "@/lib/admin";
import type { EntityToEdit } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { isolate } from "@/lib/format";
import { deleteEntity, saveEntity } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("entities");
  return { title: t("title") };
}

export default async function EntitiesPage() {
  const entities = await adminApi<EntityToEdit[]>("/api/entities");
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
                <p className="font-semibold [overflow-wrap:anywhere]">
                  <bdi>{entityName(entity, locale)}</bdi>
                </p>
                <p className="flex flex-wrap gap-x-5 text-sm text-muted [overflow-wrap:anywhere]">
                  {routing.locales
                    .filter((language) => language !== locale)
                    .map((language) => (
                      <bdi key={language} lang={language}>
                        {entityName(entity, language)}
                      </bdi>
                    ))}
                </p>
                <ActionForm action={saveEntity.bind(null, entity.id)} done={t("saved")} className="mt-1">
                  <FormDetails
                    summary={t("edit", { name: isolate(entityName(entity, locale)) })}
                    className="text-accent [overflow-wrap:anywhere]"
                  >
                    <EntityFields entity={entity} />
                    <SubmitButton className="button-secondary">{t("save")}</SubmitButton>
                  </FormDetails>
                </ActionForm>
                <ActionForm action={deleteEntity.bind(null, entity.id)}>
                  <FormDetails summary={t("remove", { name: isolate(entityName(entity, locale)) })} className="text-danger [overflow-wrap:anywhere]">
                    <p className="mb-3 max-w-[60ch] text-sm text-muted">{t("removeText")}</p>
                    <SubmitButton className="button-danger">{t("removeForGood")}</SubmitButton>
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

function EntityFields({ entity }: { entity?: EntityToEdit }) {
  const t = useTranslations("entities");
  return (
    <div className="mb-3 grid items-end gap-3 md:grid-cols-3">
      {entity && <VersionField version={entity.version} />}
      <TextField name="nameFr" label={t("nameFr")} value={entity?.nameFr} lang="fr" />
      <TextField name="nameAr" label={t("nameAr")} value={entity?.nameAr} lang="ar" />
      <TextField name="nameEn" label={t("nameEn")} value={entity?.nameEn} lang="en" />
    </div>
  );
}
