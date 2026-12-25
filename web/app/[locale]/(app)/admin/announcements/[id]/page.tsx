import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DeleteForm } from "@/components/admin/delete-form";
import { AnnouncementPreview, PeriodPreview } from "@/components/admin/previews";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SelectField, SubmitButton, TextField, VersionField } from "@/components/form";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { routing } from "@/i18n/routing";
import { adminApi } from "@/lib/admin";
import type { Announcement } from "@/lib/api";
import { announcementLevelValues } from "@/lib/api-schema";
import { suffixes } from "@/lib/languages";
import { toMoroccanClock } from "@/lib/moroccan-time";
import { deleteAnnouncement, saveAnnouncement } from "../../actions";

type Props = PageProps<"/[locale]/admin/announcements/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations("announcements");
  return { title: t((await params).id === "new" ? "new" : "edit") };
}

export default async function AnnouncementPage({ params }: Props) {
  const { id } = await params;
  const announcements = await adminApi<Announcement[]>("/api/announcements?all=true");
  if (!announcements.ok) return <FailureMessage failure={announcements.failure} />;
  const announcement = announcements.data.find((announcement) => announcement.id === id);
  if (!announcement && id !== "new") notFound();

  const t = await getTranslations();
  const startsAt = toMoroccanClock(announcement?.startsAt ?? new Date().toISOString());
  const endsAt = announcement?.endsAt ? toMoroccanClock(announcement.endsAt) : undefined;
  return (
    <>
      <PageHeader
        title={t(announcement ? "announcements.edit" : "announcements.new")}
        trail={[{ href: "/admin/announcements", label: t("announcements.title") }]}
        actions={
          announcement && (
            <DeleteForm
              action={deleteAnnouncement.bind(null, announcement.id)}
              title={t("announcements.deleteTitle")}
              text={t("announcements.deleteText")}
            />
          )
        }
      />
      <ActionForm
        action={saveAnnouncement.bind(null, announcement?.id ?? null)}
        done={t("announcements.saved")}
        draft="announcement"
        className="grid max-w-6xl gap-6"
      >
        {announcement && <VersionField version={announcement.version} />}
        <Panel title={t("announcements.period")} description={t("announcements.periodHint")}>
          <div className="grid items-end gap-5 sm:grid-cols-3">
            <TextField name="startsAt" type="datetime-local" dir="ltr" label={t("announcements.startsAt")} value={startsAt} />
            <TextField name="endsAt" type="datetime-local" dir="ltr" required={false} label={t("announcements.endsAt")} value={endsAt} />
            <SelectField
              name="level"
              label={t("announcements.level")}
              required
              value={announcement?.level ?? "INFO"}
              options={announcementLevelValues.map((value) => ({ value, label: t(`announcements.levels.${value}`) }))}
            />
          </div>
          <PeriodPreview startsAt={startsAt} endsAt={endsAt} />
        </Panel>
        <Panel title={t("announcements.problem")} description={t("announcements.problemText")}>
          <div className="max-w-xs">
            <TextField name="mainNumber" dir="ltr" required={false} label={t("announcements.mainNumber")} value={announcement?.mainNumber?.toString()} />
          </div>
        </Panel>
        {await Promise.all(
          routing.locales.map(async (locale) => {
            const field = `text${suffixes[locale]}` as const;
            const words = await getTranslations({ locale, namespace: "ui.announcements" });
            return (
              <Panel key={locale} title={t(`admin.languages.${locale}`)}>
                <div className="grid gap-x-6 gap-y-4 lg:grid-cols-2">
                  <TextField
                    name={field}
                    rows={3}
                    lang={locale}
                    dir={locale === "ar" ? "rtl" : "ltr"}
                    label={t(`announcements.${field}`)}
                    value={announcement?.[field]}
                  />
                  <AnnouncementPreview
                    locale={locale}
                    level={announcement?.level}
                    text={announcement?.[field]}
                    words={{ INFO: words("INFO"), WARNING: words("WARNING"), OUTAGE: words("OUTAGE") }}
                  />
                </div>
              </Panel>
            );
          }),
        )}
        <div>
          <SubmitButton>{t(announcement ? "admin.save" : "announcements.add")}</SubmitButton>
        </div>
      </ActionForm>
    </>
  );
}
