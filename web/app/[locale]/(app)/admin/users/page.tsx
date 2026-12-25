import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { UserList } from "@/components/admin/user-list";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, FormDetails, SelectField, SubmitButton } from "@/components/form";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { Cell } from "@/components/ui/table";
import { adminApi } from "@/lib/admin";
import { Link } from "@/i18n/navigation";
import { type Entity, getMe, type ManagedUser, type Person } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { formatNumber, isolate } from "@/lib/format";
import { fold } from "@/lib/text-search";
import { handOverTickets, setUserActive, setUserEntity } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("users");
  return { title: t("title") };
}

export default async function UsersPage() {
  const [users, entities, agents, me] = await Promise.all([
    adminApi<ManagedUser[]>("/api/users"),
    adminApi<Entity[]>("/api/entities"),
    adminApi<Person[]>("/api/agents"),
    getMe(),
  ]);
  if (!users.ok) return <FailureMessage failure={users.failure} />;
  if (!entities.ok) return <FailureMessage failure={entities.failure} />;
  if (!agents.ok) return <FailureMessage failure={agents.failure} />;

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
          { label: t("users.entity"), className: "w-1/3" },
          { label: t("users.access") },
        ]}
        users={users.data.map(({ id, name, email, role, entity, active, openTickets }) => {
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
                <Cell>{role ? t(`roles.${role}.name`) : <Badge tone="warning">{t("users.noAccess")}</Badge>}</Cell>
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
                <Cell wide>
                  {/* The form stays when no ticket is left, or its message would go with it */}
                  <ActionForm action={handOverTickets.bind(null, id)} done={t("users.handedOver")}>
                    {openTickets > 0 && (
                      <>
                        <Link href={`/tickets?assignee=${id}`} className="text-accent underline">
                          {t("users.openTickets", { count: openTickets, n: formatNumber(openTickets, locale) })}
                        </Link>
                        <FormDetails summary={t("users.handOver")}>
                          <div className="my-2 flex flex-wrap gap-2">
                            <SelectField
                              name="assigneeId"
                              label={t("users.handOverTo", { name: isolate(name) })}
                              labelHidden
                              options={[
                                { value: "", label: t("users.nobody") },
                                ...agents.data.filter((agent) => agent.id !== id).map((agent) => ({ value: agent.id, label: agent.name })),
                              ]}
                            />
                            <SubmitButton className="button-secondary">{t("users.handOverSubmit")}</SubmitButton>
                          </div>
                        </FormDetails>
                      </>
                    )}
                  </ActionForm>
                  {me.ok && me.data.id !== id && (
                    <ActionForm action={setUserActive.bind(null, id, !active)} done={t(active ? "users.accessGiven" : "users.accessClosed")}>
                      <SubmitButton className="button-secondary">
                        {t(active ? "users.closeAccess" : "users.giveAccess")} <span className="sr-only">{t("users.accessOf", { name: isolate(name) })}</span>
                      </SubmitButton>
                    </ActionForm>
                  )}
                </Cell>
              </>
            ),
          };
        })}
      />
    </>
  );
}
