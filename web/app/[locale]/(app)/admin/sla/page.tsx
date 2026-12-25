import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { SlaFields } from "@/components/admin/sla-fields";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SubmitButton, VersionField } from "@/components/form";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Link } from "@/i18n/navigation";
import { adminApi } from "@/lib/admin";
import type { Calendar, Sla } from "@/lib/api";
import { countWorkedDays, workedMinutes } from "@/lib/calendar";
import { formatNumber } from "@/lib/format";
import { saveSla } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sla");
  return { title: t("title") };
}

export default async function SlaPage() {
  const [sla, calendar] = await Promise.all([adminApi<Sla>("/api/settings/sla"), adminApi<Calendar>("/api/calendar")]);
  if (!sla.ok) return <FailureMessage failure={sla.failure} />;
  if (!calendar.ok) return <FailureMessage failure={calendar.failure} />;

  const t = await getTranslations("sla");
  const locale = await getLocale();
  const { schedule } = calendar.data;
  const say = (unit: "hours" | "days", count: number) => t(unit, { count, n: formatNumber(count, locale) });
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="grid max-w-3xl gap-4">
        <Notice title={t("week", { hours: say("hours", workedMinutes(schedule) / 60), days: say("days", countWorkedDays(schedule)) })}>
          {t("scope")}{" "}
          <Link href="/admin/calendar" className="link">
            {t("calendar")}
          </Link>
        </Notice>
        <Panel>
          <ActionForm action={saveSla} done={t("saved")}>
            <VersionField version={sla.data.version} />
            <SlaFields sla={sla.data} schedule={schedule} />
            <SubmitButton>{t("save")}</SubmitButton>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
