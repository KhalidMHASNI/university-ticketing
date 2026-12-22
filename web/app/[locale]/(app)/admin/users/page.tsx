import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SelectField, SubmitButton } from "@/components/form";
import { api, type Entity, type User } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { isolate } from "@/lib/format";
import { setUserEntity } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("users");
  return { title: t("title") };
}

export default async function UsersPage() {
  const [users, entities] = await Promise.all([api<User[]>("/api/users"), api<Entity[]>("/api/entities")]);
  if (!users.ok) return <FailureMessage failure={users.failure} />;
  if (!entities.ok) return <FailureMessage failure={entities.failure} />;

  const t = await getTranslations();
  const locale = await getLocale();
  const options = [
    { value: "", label: t("users.noEntity") },
    ...entities.data.map((entity) => ({ value: entity.id, label: entityName(entity, locale) })),
  ];
  return (
    <>
      <h1 className="text-3xl font-bold text-carbon">{t("users.title")}</h1>
      <p className="mt-2">{t("users.intro")}</p>
      <table role="table" className="data-table mt-5">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader">{t("users.name")}</th>
            <th role="columnheader">{t("users.email")}</th>
            <th role="columnheader" className="w-36">{t("users.role")}</th>
            <th role="columnheader" className="w-2/5">{t("users.entity")}</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {users.data.map(({ id, name, email, role, entity }) => (
            <tr key={id} role="row">
              <td role="cell">
                <bdi className="font-semibold">{name}</bdi>
                {role === "REQUESTER" && !entity && (
                  <span className="ms-2 inline-block border border-ink bg-copy-yellow px-2 text-sm">{t("users.toAttach")}</span>
                )}
              </td>
              <td role="cell">
                <bdi>{email}</bdi>
              </td>
              <td role="cell">{t(`roles.${role}.name`)}</td>
              <td role="cell" className="max-lg:basis-full">
                <ActionForm action={setUserEntity.bind(null, id)} done={t("users.saved")} className="flex flex-wrap gap-2">
                  <SelectField
                    name="entityId"
                    label={t("users.entityOf", { name: isolate(name) })}
                    labelHidden
                    value={entity?.id}
                    options={options}
                  />
                  <SubmitButton className="button-secondary">{t("users.save")}</SubmitButton>
                </ActionForm>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
