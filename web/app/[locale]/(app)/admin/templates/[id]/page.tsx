import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DeleteForm } from "@/components/admin/delete-form";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SubmitButton, TextField, VersionField } from "@/components/form";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { adminApi } from "@/lib/admin";
import type { Template } from "@/lib/api";
import { deleteTemplate, saveTemplate } from "../../actions";

type Props = PageProps<"/[locale]/admin/templates/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations("templates");
  return { title: t((await params).id === "new" ? "new" : "edit") };
}

export default async function TemplatePage({ params }: Props) {
  const { id } = await params;
  const templates = await adminApi<Template[]>("/api/templates");
  if (!templates.ok) return <FailureMessage failure={templates.failure} />;
  const template = templates.data.find((template) => template.id === id);
  if (!template && id !== "new") notFound();

  const t = await getTranslations();
  return (
    <>
      <PageHeader
        title={t(template ? "templates.edit" : "templates.new")}
        trail={[{ href: "/admin/templates", label: t("templates.title") }]}
        actions={
          template && (
            <DeleteForm
              action={deleteTemplate.bind(null, template.id)}
              title={t("templates.deleteTitle")}
              text={t("templates.deleteText")}
            />
          )
        }
      />
      <Panel className="max-w-3xl">
        <ActionForm action={saveTemplate.bind(null, template?.id ?? null)} done={t("templates.saved")} draft="template">
          {template && <VersionField version={template.version} />}
          <div className="mb-5 grid gap-5">
            <TextField name="title" label={t("templates.name")} hint={t("templates.nameHint")} value={template?.title} />
            <TextField name="body" label={t("templates.text")} hint={t("templates.textHint")} rows={12} value={template?.body} />
          </div>
          <SubmitButton>{t(template ? "admin.save" : "templates.add")}</SubmitButton>
        </ActionForm>
      </Panel>
    </>
  );
}
