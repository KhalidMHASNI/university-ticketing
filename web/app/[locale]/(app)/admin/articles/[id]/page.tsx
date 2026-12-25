import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DeleteForm } from "@/components/admin/delete-form";
import { ArticlePreview } from "@/components/admin/previews";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SelectField, SubmitButton, TextField, VersionField } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { adminApi } from "@/lib/admin";
import type { Article, ArticleProposal } from "@/lib/api";
import { categoryValues } from "@/lib/api-schema";
import { isolate } from "@/lib/format";
import { suffixes } from "@/lib/languages";
import { deleteArticle, saveArticle } from "../../actions";

type Props = PageProps<"/[locale]/admin/articles/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations("articles");
  return { title: t((await params).id === "new" ? "new" : "edit") };
}

export default async function ArticlePage({ params, searchParams }: Props) {
  const { id } = await params;
  const articles = await adminApi<Article[]>("/api/articles");
  if (!articles.ok) return <FailureMessage failure={articles.failure} />;
  const article = articles.data.find((article) => article.id === id);
  if (!article && id !== "new") notFound();

  const { proposal: wanted } = await searchParams;
  const proposals = !article && wanted ? await adminApi<ArticleProposal[]>("/api/article-proposals") : null;
  if (proposals && !proposals.ok) return <FailureMessage failure={proposals.failure} />;
  // Dealt with by somebody else in the meantime
  const proposal = proposals ? (proposals.data.find(({ id }) => id === wanted) ?? notFound()) : undefined;
  const suffix = proposal && suffixes[proposal.language];
  const start: Partial<Article> | undefined =
    article ?? (proposal && { category: proposal.category, [`title${suffix}`]: proposal.title, [`body${suffix}`]: proposal.body });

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
      {proposal && (
        <Notice className="mb-6">
          {t("articles.fromProposal", { name: isolate(proposal.proposedBy.name) })}{" "}
          <Link href={`/tickets/${proposal.ticketNumber}`} className="link">
            {t("ticket.title", { number: String(proposal.ticketNumber) })}
          </Link>
        </Notice>
      )}
      <ActionForm action={saveArticle.bind(null, article?.id ?? null, proposal?.id ?? null)} done={t("articles.saved")} draft={`article${proposal?.id ?? ""}`} className="grid gap-6">
        {article && <VersionField version={article.version} />}
        <Panel>
          <div className="grid items-start gap-x-6 gap-y-4 lg:grid-cols-2">
            <SelectField
              name="category"
              label={t("articles.category")}
              required
              value={start?.category}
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
                  <TextField {...language} name={title} label={t(`articles.${title}`)} value={start?.[title]} />
                  <TextField {...language} name={body} label={t(`articles.${body}`)} rows={14} value={start?.[body]} />
                </div>
                <ArticlePreview locale={locale} title={start?.[title]} body={start?.[body]} />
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
