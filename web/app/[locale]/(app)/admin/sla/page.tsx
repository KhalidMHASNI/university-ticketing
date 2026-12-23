import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SlaFields } from "@/components/admin/sla-fields";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SubmitButton } from "@/components/form";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { adminApi } from "@/lib/admin";
import type { Sla } from "@/lib/api";
import { saveSla } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sla");
  return { title: t("title") };
}

export default async function SlaPage() {
  const sla = await adminApi<Sla>("/api/settings/sla");
  if (!sla.ok) return <FailureMessage failure={sla.failure} />;

  const t = await getTranslations("sla");
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="grid max-w-3xl gap-4">
        <Notice>{t("scope")}</Notice>
        <Panel>
          <ActionForm action={saveSla} done={t("saved")}>
            <SlaFields sla={sla.data} />
            <SubmitButton>{t("save")}</SubmitButton>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
