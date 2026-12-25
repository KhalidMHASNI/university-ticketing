import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ServicePreview } from "@/components/admin/previews";
import { ServiceIconField } from "@/components/admin/service-icon-field";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SelectField, SubmitButton, TextField, VersionField } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { routing } from "@/i18n/routing";
import { adminApi } from "@/lib/admin";
import type { Service } from "@/lib/api";
import { categoryValues, priorityValues } from "@/lib/api-schema";
import { suffixes } from "@/lib/languages";
import { saveService } from "../../actions";

type Props = PageProps<"/[locale]/admin/services/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations("services");
  return { title: t((await params).id === "new" ? "new" : "edit") };
}

export default async function ServicePage({ params }: Props) {
  const { id } = await params;
  const services = await adminApi<Service[]>("/api/services?all=true");
  if (!services.ok) return <FailureMessage failure={services.failure} />;
  const service = services.data.find((service) => service.id === id);
  if (!service && id !== "new") notFound();

  const t = await getTranslations();
  // A new one goes to the end, with room to move others in between
  const position = service?.position ?? Math.min(Math.max(0, ...services.data.map(({ position }) => position)) + 10, 1000);
  return (
    <>
      <PageHeader
        title={t(service ? "services.edit" : "services.new")}
        trail={[{ href: "/admin/services", label: t("services.title") }]}
        description={
          service && <Badge tone={service.active ? "success" : "neutral"}>{t(service.active ? "services.on" : "services.off")}</Badge>
        }
      />
      <ActionForm action={saveService.bind(null, service?.id ?? null)} done={t("services.saved")} draft="service" className="grid gap-6">
        {service && <VersionField version={service.version} />}
        <Panel>
          <div className="grid gap-5">
            <ServiceIconField value={service?.icon ?? "OTHER"} />
            <div className="grid items-end gap-x-6 gap-y-4 md:grid-cols-3">
              <SelectField
                name="category"
                label={t("services.category")}
                required
                value={service?.category}
                options={[
                  { value: "", label: t("services.chooseCategory") },
                  ...categoryValues.map((value) => ({ value, label: t(`categories.${value}`) })),
                ]}
              />
              <SelectField
                name="priority"
                label={t("services.priority")}
                required
                value={service?.priority ?? "NORMAL"}
                options={priorityValues.map((value) => ({ value, label: t(`priorities.${value}`) }))}
              />
              <TextField name="position" type="number" dir="ltr" label={t("services.position")} hint={t("services.positionHint")} value={String(position)} />
            </div>
          </div>
        </Panel>
        {await Promise.all(
          routing.locales.map(async (locale) => {
            const suffix = suffixes[locale];
            const language = { lang: locale, dir: locale === "ar" ? "rtl" : "ltr" } as const;
            const words = await getTranslations({ locale, namespace: "services" });
            return (
              <Panel key={locale} title={t(`admin.languages.${locale}`)}>
                <div className="grid gap-x-6 gap-y-5 lg:grid-cols-2">
                  <div className="grid content-start gap-4">
                    <TextField {...language} name={`name${suffix}`} label={t(`services.name${suffix}`)} value={service?.[`name${suffix}`]} />
                    <TextField {...language} name={`description${suffix}`} rows={3} label={t(`services.description${suffix}`)} value={service?.[`description${suffix}`]} />
                    <TextField {...language} name={`hint${suffix}`} rows={6} label={t(`services.hint${suffix}`)} hint={t("services.hintFormat")} value={service?.[`hint${suffix}`]} />
                  </div>
                  <ServicePreview locale={locale} service={service} toTell={words("toTell")} />
                </div>
              </Panel>
            );
          }),
        )}
        {/* The first button is the one that Enter in a field uses: it never changes who sees the service */}
        <div className="panel flex w-fit flex-wrap gap-2 p-2 shadow-raised lg:sticky lg:bottom-4">
          {service && !service.active ? (
            <>
              <SubmitButton name="active" value="false" className="button-secondary">
                {t("admin.save")}
              </SubmitButton>
              <SubmitButton name="active" value="true">
                {t("services.switchOn")}
              </SubmitButton>
            </>
          ) : (
            <>
              <SubmitButton name="active" value="true">
                {t(service ? "admin.save" : "services.add")}
              </SubmitButton>
              <SubmitButton name="active" value="false" className="button-secondary">
                {t(service ? "services.switchOff" : "services.addOff")}
              </SubmitButton>
            </>
          )}
        </div>
      </ActionForm>
    </>
  );
}
