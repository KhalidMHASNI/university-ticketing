import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DeleteForm } from "@/components/admin/delete-form";
import { ArticlePreview } from "@/components/admin/previews";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SelectField, SubmitButton, TextField, VersionField } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { routing } from "@/i18n/routing";
import { adminApi } from "@/lib/admin";
import type { Article } from "@/lib/api";
import { categoryValues } from "@/lib/api-schema";
import { suffixes } from "@/lib/languages";
import { deleteArticle, saveArticle } from "../../actions";

type Props = PageProps<"/[locale]/admin/articles/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations("articles");
  return { title: t((await params).id === "new" ? "new" : "edit") };
}

export default async function ArticlePage({ params }: Props) {
  const { id } = await params;
  const articles = await adminApi<Article[]>("/api/articles");
  if (!articles.ok) return <FailureMessage failure={articles.failure} />;
  const article = articles.data.find((article) => article.id === id);
  if (!article && id !== "new") notFound();

  const t = await getTranslations();
  return (
    <>
      <PageHeader
        title={t(article ? "articles.edit" : "articles.new")}
        trail={[{ href: "/admin/articles", label: t("articles.title") }]}
        description={
          article && (
            <Badge tone={article.published ? "success" : "warning"}>
              {t(article.published ? "articles.published" : "articles.draft")}
            </Badge>
          )
        }
        actions={
          article && (
            <>
              {article.published && (
                <ButtonLink href={`/help/${article.id}`} icon="eye">
                  {t("articles.read")}
                </ButtonLink>
              )}
              <DeleteForm
                action={deleteArticle.bind(null, article.id)}
                title={t("articles.deleteTitle")}
                text={t("articles.deleteText")}
              />
            </>
          )
        }
      />
      <ActionForm action={saveArticle.bind(null, article?.id ?? null)} done={t("articles.saved")} draft="article" className="grid gap-6">
        {article && <VersionField version={article.version} />}
        <Panel>
          <div className="grid items-start gap-x-6 gap-y-4 lg:grid-cols-2">
            <SelectField
              name="category"
              label={t("articles.category")}
              required
              value={article?.category}
              options={[
                { value: "", label: t("articles.chooseCategory") },
                ...categoryValues.map((value) => ({ value, label: t(`categories.${value}`) })),
              ]}
            />
            <p className="max-w-[60ch] text-sm text-muted">{t("articles.format")}</p>
          </div>
        </Panel>
        {routing.locales.map((locale) => {
          const title = `title${suffixes[locale]}` as const;
          const body = `body${suffixes[locale]}` as const;
          const language = { lang: locale, dir: locale === "ar" ? "rtl" : "ltr" } as const;
          return (
            <Panel key={locale} title={t(`admin.languages.${locale}`)}>
              <div className="grid gap-x-6 gap-y-5 lg:grid-cols-2">
                <div className="grid content-start gap-4">
                  <TextField {...language} name={title} label={t(`articles.${title}`)} value={article?.[title]} />
                  <TextField {...language} name={body} label={t(`articles.${body}`)} rows={14} value={article?.[body]} />
                </div>
                <ArticlePreview locale={locale} title={article?.[title]} body={article?.[body]} />
              </div>
            </Panel>
          );
        })}
        {/* The first button is the one that Enter in a title uses: it never changes who sees the article */}
        <div className="panel flex w-fit flex-wrap gap-2 p-2 shadow-raised lg:sticky lg:bottom-4">
          {article?.published ? (
            <>
              <SubmitButton name="published" value="true">
                {t("admin.save")}
              </SubmitButton>
              <SubmitButton name="published" value="false" className="button-secondary">
                {t("articles.unpublish")}
              </SubmitButton>
            </>
          ) : (
            <>
              <SubmitButton name="published" value="false" className="button-secondary">
                {t("articles.saveDraft")}
              </SubmitButton>
              <SubmitButton name="published" value="true">
                {t("articles.publish")}
              </SubmitButton>
            </>
          )}
        </div>
      </ActionForm>
    </>
  );
}
