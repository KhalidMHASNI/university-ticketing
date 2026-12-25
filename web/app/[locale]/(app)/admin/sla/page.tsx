import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { SlaFields } from "@/components/admin/sla-fields";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SubmitButton, TextField, VersionField } from "@/components/form";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Link } from "@/i18n/navigation";
import { adminApi } from "@/lib/admin";
import type { Calendar, FollowUp, Sla } from "@/lib/api";
import { countWorkedDays, workedMinutes } from "@/lib/calendar";
import { formatNumber } from "@/lib/format";
import { saveFollowUp, saveSla } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sla");
  return { title: t("title") };
}

export default async function SlaPage() {
  const [sla, calendar, followUp] = await Promise.all([
    adminApi<Sla>("/api/settings/sla"),
    adminApi<Calendar>("/api/calendar"),
    adminApi<FollowUp>("/api/settings/follow-up"),
  ]);
  if (!sla.ok) return <FailureMessage failure={sla.failure} />;
  if (!calendar.ok) return <FailureMessage failure={calendar.failure} />;
  if (!followUp.ok) return <FailureMessage failure={followUp.failure} />;

  const t = await getTranslations("sla");
  const auto = await getTranslations("followUp");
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
        <Panel title={auto("title")} description={auto("intro")}>
          <ActionForm action={saveFollowUp} done={auto("saved")} className="grid gap-5">
            <VersionField version={followUp.data.version} />
            {(["remindAfterDays", "closeAfterDays"] as const).map((name) => (
              <TextField key={name} name={name} type="number" dir="ltr" required={false} label={auto(name)} hint={auto(`${name}Hint`)} value={followUp.data[name]?.toString()} />
            ))}
            <SubmitButton className="button w-fit">{auto("save")}</SubmitButton>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
