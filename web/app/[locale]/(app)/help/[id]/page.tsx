import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArticleBody } from "@/components/article-body";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SubmitButton } from "@/components/form";
import { ButtonLink } from "@/components/ui/button";
import { LinkPending } from "@/components/ui/link-pending";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Link } from "@/i18n/navigation";
import { api, type Article, getMe } from "@/lib/api";
import { helpSearch } from "@/lib/help-query";
import { inLanguage } from "@/lib/languages";
import { judgeArticle } from "../actions";

type Props = PageProps<"/[locale]/help/[id]">;

// shortcut: reads every article to show one, as the API has no other way; ask for one by its id once it can be had
const getArticles = cache(() => api<Article[]>("/api/articles"));

async function loadArticle({ params }: Props) {
  const { id } = await params;
  const articles = await getArticles();
  if (!articles.ok) return articles;
  const published = articles.data.filter(({ published }) => published);
  const article = published.find((article) => article.id === id) ?? notFound();
  const related = published.filter(({ category }) => category === article.category && article.id !== id);
  return { ok: true as const, article, related };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const result = await loadArticle(props);
  if (!result.ok) return { title: (await getTranslations("failures"))(`${result.failure}.title`) };
  return { title: inLanguage(result.article, "title", await getLocale()) };
}

export default async function HelpArticlePage(props: Props) {
  const [me, result] = await Promise.all([getMe(), loadArticle(props)]);
  if (!me.ok) return <FailureMessage failure={me.failure} />;
  if (!result.ok) return <FailureMessage failure={result.failure} />;

  const { article, related } = result;
  const t = await getTranslations();
  const locale = await getLocale();
  const { category } = article;
  return (
    <>
      <PageHeader
        title={<bdi>{inLanguage(article, "title", locale)}</bdi>}
        trail={[
          { href: "/help", label: t("help.title") },
          { href: `/help${helpSearch({ category })}`, label: t(`categories.${category}`) },
        ]}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,48rem)_20rem]">
        <Panel>
          <ArticleBody text={inLanguage(article, "body", locale)} />
          <ActionForm action={judgeArticle.bind(null, article.id)} done={t("help.judged")} className="mt-8 border-t border-line pt-5">
            <fieldset className="flex flex-wrap items-center gap-2">
              <legend className="mb-2 font-semibold">{t("help.judge")}</legend>
              <SubmitButton name="helpful" value="true" className="button-secondary">
                {t("help.yes")}
              </SubmitButton>
              <SubmitButton name="helpful" value="false" className="button-secondary">
                {t("help.no")}
              </SubmitButton>
            </fieldset>
          </ActionForm>
        </Panel>
        <div className="grid gap-6">
          {me.data.role === "REQUESTER" && (
            <Panel title={t("help.stillStuck")} description={t("help.stillStuckText")}>
              <ButtonLink href={`/tickets/new${helpSearch({ category })}`} variant="primary" icon="plus">
                {t("help.openTicket")}
              </ButtonLink>
            </Panel>
          )}
          {related.length > 0 && (
            <Panel title={t("help.related")}>
              <ul className="grid gap-2">
                {related.map((article) => (
                  <li key={article.id}>
                    <Link href={`/help/${article.id}`} className="link">
                      <bdi>{inLanguage(article, "title", locale)}</bdi>
                      <LinkPending />
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
