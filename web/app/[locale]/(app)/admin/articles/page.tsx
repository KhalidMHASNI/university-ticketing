import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Outcome } from "@/components/admin/outcome";
import { FailureMessage } from "@/components/failure-message";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkPending } from "@/components/ui/link-pending";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Cell, Row, Table } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { adminApi } from "@/lib/admin";
import type { Article } from "@/lib/api";
import { inLanguage } from "@/lib/languages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("articles");
  return { title: t("title") };
}

export default async function ArticlesPage({ searchParams }: PageProps<"/[locale]/admin/articles">) {
  const articles = await adminApi<Article[]>("/api/articles");
  if (!articles.ok) return <FailureMessage failure={articles.failure} />;

  const t = await getTranslations();
  const locale = await getLocale();
  return (
    <>
      <PageHeader
        title={t("articles.title")}
        description={t("articles.intro")}
        actions={
          <ButtonLink href="/admin/articles/new" variant="primary" icon="plus">
            {t("articles.new")}
          </ButtonLink>
        }
      />
      <Outcome kind="articles" done={(await searchParams).done} />
      <Panel flush>
        {articles.data.length === 0 ? (
          <EmptyState icon="book" title={t("articles.none")} text={t("articles.noneText")} />
        ) : (
          <Table
            columns={[
              { label: t("articles.name") },
              { label: t("articles.category"), className: "w-56" },
              { label: t("articles.state"), className: "w-36" },
            ]}
          >
            {articles.data.map((article) => (
              <Row key={article.id}>
                <Cell wide>
                  <Link href={`/admin/articles/${article.id}`} className="font-semibold hover:text-accent hover:underline">
                    <bdi>{inLanguage(article, "title", locale)}</bdi>
                    <LinkPending />
                  </Link>
                </Cell>
                <Cell className="text-muted">{t(`categories.${article.category}`)}</Cell>
                <Cell>
                  <Badge tone={article.published ? "success" : "warning"}>
                    {t(article.published ? "articles.published" : "articles.draft")}
                  </Badge>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}
