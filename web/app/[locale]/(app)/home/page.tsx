import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { FailureMessage } from "@/components/failure-message";
import { NoEntityNotice } from "@/components/no-entity-notice";
import { getMe } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { isolate } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home");
  return { title: t("title") };
}

export default async function HomePage() {
  const me = await getMe();
  if (!me.ok) return <FailureMessage failure={me.failure} />;

  const { name, email, role, entity } = me.data;
  const t = await getTranslations();
  return (
    <>
      <h1 className="text-3xl font-bold text-carbon">
        {t("home.greeting", { name: isolate(name) })}
      </h1>
      {role === "REQUESTER" && !entity && (
        <NoEntityNotice />
      )}
      <dl className="fields mt-6 md:auto-cols-fr md:grid-flow-col">
        <div>
          <dt>{t("home.role")}</dt>
          <dd className="font-semibold">{t(`roles.${role}.name`)}</dd>
          <dd className="mt-1 text-sm">{t(`roles.${role}.text`)}</dd>
        </div>
        {entity && (
          <div>
            <dt>{t("home.entity")}</dt>
            <dd className="font-semibold">{entityName(entity, await getLocale())}</dd>
          </div>
        )}
        {email && (
          <div>
            <dt>{t("home.email")}</dt>
            <dd className="font-semibold">
              <bdi>{email}</bdi>
            </dd>
          </div>
        )}
      </dl>
    </>
  );
}
