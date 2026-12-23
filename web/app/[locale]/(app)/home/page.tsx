import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { FailureMessage } from "@/components/failure-message";
import { RequesterHome } from "@/components/home/requester-home";
import { StaffHome } from "@/components/home/staff-home";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Threshold } from "@/components/zellige";
import { getMe } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { isolate } from "@/lib/format";
import { loadRequesterHome, loadStaffHome } from "@/lib/home";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home");
  return { title: t("title") };
}

export default async function HomePage() {
  const me = await getMe();
  if (!me.ok) return <FailureMessage failure={me.failure} />;

  const { name, role, entity } = me.data;
  const t = await getTranslations();
  const title = t("home.greeting", { name: isolate(name) });
  if (role !== "REQUESTER") {
    return (
      <>
        <Threshold>
          <PageHeader title={title} description={t(`roles.${role}.text`)} />
        </Threshold>
        <StaffHome {...await loadStaffHome(role)} />
      </>
    );
  }
  return (
    <>
      <Threshold>
        <PageHeader
          title={title}
          description={entity ? t("dashboard.requester.entity", { entity: isolate(entityName(entity, await getLocale())) }) : t("roles.REQUESTER.text")}
          actions={
            entity && (
              <>
                <ButtonLink href="/tickets">{t("dashboard.requester.entityTickets")}</ButtonLink>
                <ButtonLink href="/tickets/new" variant="primary" icon="plus">
                  {t("nav.newTicket")}
                </ButtonLink>
              </>
            )
          }
        />
      </Threshold>
      <RequesterHome {...await loadRequesterHome(entity)} />
    </>
  );
}
