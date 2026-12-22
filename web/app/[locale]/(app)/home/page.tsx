import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { FailureMessage } from "@/components/failure-message";
import { getMe } from "@/lib/api";
import { entityName } from "@/lib/entity-name";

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
        {/* The two characters isolate a name written in the other direction, as <bdi> does */}
        {t("home.greeting", { name: `\u2068${name}\u2069` })}
      </h1>
      {role === "REQUESTER" && !entity && (
        <section className="mt-6 border-s-4 border-carbon bg-copy-yellow px-4 py-3">
          <h2 className="font-bold">{t("home.noEntityTitle")}</h2>
          <p className="mt-1 max-w-[75ch]">{t("home.noEntityText")}</p>
        </section>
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
