import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { UserList } from "@/components/admin/user-list";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SelectField, SubmitButton } from "@/components/form";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { Cell } from "@/components/ui/table";
import { adminApi } from "@/lib/admin";
import type { Entity, User } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { isolate } from "@/lib/format";
import { fold } from "@/lib/text-search";
import { setUserEntity } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("users");
  return { title: t("title") };
}

export default async function UsersPage() {
  const [users, entities] = await Promise.all([adminApi<User[]>("/api/users"), adminApi<Entity[]>("/api/entities")]);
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
      <PageHeader title={t("users.title")} description={t("users.intro")} />
      <UserList
        columns={[
          { label: t("users.name") },
          { label: t("users.email") },
          { label: t("users.role"), className: "w-36" },
          { label: t("users.entity"), className: "w-2/5" },
        ]}
        users={users.data.map(({ id, name, email, role, entity }) => {
          const waiting = role === "REQUESTER" && !entity;
          return {
            id,
            waiting,
            text: fold([name, email, entity && [entity.nameFr, entity.nameAr, entity.nameEn]].flat().join(" ")),
            cells: (
              <>
                <Cell>
                  <span className="flex flex-wrap items-center gap-2">
                    <Avatar name={name} />
                    <bdi className="font-semibold">{name}</bdi>
                    {waiting && <Badge tone="warning">{t("users.toAttach")}</Badge>}
                  </span>
                </Cell>
                <Cell>
                  <bdi>{email}</bdi>
                </Cell>
                <Cell>{t(`roles.${role}.name`)}</Cell>
                <Cell wide>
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
                </Cell>
              </>
            ),
          };
        })}
      />
    </>
  );
}
