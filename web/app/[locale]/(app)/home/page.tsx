import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Arrival, isFirstVisit } from "@/components/arrival";
import { FailureMessage } from "@/components/failure-message";
import { RequesterHome } from "@/components/home/requester-home";
import { StaffHome } from "@/components/home/staff-home";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { getMe, getRole } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { formatDay, isolate } from "@/lib/format";
import { loadRequesterHome, loadStaffHome } from "@/lib/home";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home");
  return { title: t("title") };
}

export default async function HomePage() {
  const asked = await getRole();
  const [me, staff, requester] = await Promise.all([
    getMe(),
    asked && asked !== "REQUESTER" ? loadStaffHome(asked) : null,
    asked === "REQUESTER" ? loadRequesterHome() : null,
  ]);
  if (!me.ok) return <FailureMessage failure={me.failure} />;

  const { name, entity } = me.data;
  const t = await getTranslations();
  const title = t("home.greeting", { name: isolate(name) });
  if (staff) {
    return (
      <>
        <PageHeader title={title} description={formatDay(new Date().toISOString(), await getLocale())} />
        <Arrival page="home" first={await isFirstVisit("home")}>
          <StaffHome {...staff} />
        </Arrival>
      </>
    );
  }
  return (
    <>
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
      {requester && <RequesterHome {...requester} hasEntity={entity !== null} />}
    </>
  );
}
