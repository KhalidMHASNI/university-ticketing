import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Outcome } from "@/components/admin/outcome";
import { DateTime } from "@/components/date-time";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SubmitButton } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkPending } from "@/components/ui/link-pending";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Cell, Row, Table } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { adminApi } from "@/lib/admin";
import type { Article, ArticleFeedback, ArticleProposal, MissedSearch } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { inLanguage } from "@/lib/languages";
import { refuseProposal, settleSearch } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("articles");
  return { title: t("title") };
}

export default async function ArticlesPage({ searchParams }: PageProps<"/[locale]/admin/articles">) {
  const [articles, proposals, feedback, searches] = await Promise.all([
    adminApi<Article[]>("/api/articles"),
    adminApi<ArticleProposal[]>("/api/article-proposals"),
    adminApi<ArticleFeedback[]>("/api/article-feedback"),
    adminApi<MissedSearch[]>("/api/missed-searches"),
  ]);
  if (!articles.ok) return <FailureMessage failure={articles.failure} />;
  if (!proposals.ok) return <FailureMessage failure={proposals.failure} />;
  if (!feedback.ok) return <FailureMessage failure={feedback.failure} />;
  if (!searches.ok) return <FailureMessage failure={searches.failure} />;
  const opinions = new Map(feedback.data.map((counted) => [counted.articleId, counted]));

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
      {proposals.data.length > 0 && (
        <Panel title={t("articles.proposals")} description={t("articles.proposalsText")} className="mb-6">
          <ul className="grid gap-4">
            {proposals.data.map(({ id, title, ticketNumber, proposedBy, at }) => (
              <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="min-w-0 grow basis-60">
                  <Link href={`/admin/articles/new?proposal=${id}`} className="link font-semibold [overflow-wrap:anywhere]">
                    <bdi>{title}</bdi>
                    <LinkPending />
                  </Link>
                  <span className="block text-sm text-muted">
                    <bdi>{proposedBy.name}</bdi> · <Link href={`/tickets/${ticketNumber}`} className="link">{t("ticket.title", { number: String(ticketNumber) })}</Link> · <DateTime value={at} />
                  </span>
                </span>
                <ActionForm action={refuseProposal.bind(null, id)}>
                  <SubmitButton className="button-secondary">{t("articles.refuse")}</SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel flush>
        {articles.data.length === 0 ? (
          <EmptyState icon="book" title={t("articles.none")} text={t("articles.noneText")} />
        ) : (
          <Table
            columns={[
              { label: t("articles.name") },
              { label: t("articles.category"), className: "w-56" },
              { label: t("articles.state"), className: "w-36" },
              { label: t("articles.opinions"), className: "w-52" },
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
                <Cell>
                  <Opinions counted={opinions.get(article.id)} />
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
      {searches.data.length > 0 && (
        <Panel title={t("articles.missed")} description={t("articles.missedText")} className="mt-6">
          <ul className="grid gap-3">
            {searches.data.map(({ id, words, times }) => (
              <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="min-w-0 grow basis-60 [overflow-wrap:anywhere]">
                  <bdi className="font-semibold">{words}</bdi>{" "}
                  <span className="text-sm text-muted">{t("articles.times", { count: times, n: formatNumber(times, locale) })}</span>
                </span>
                <ActionForm action={settleSearch.bind(null, id)}>
                  <SubmitButton className="button-secondary">
                    {t("articles.settle")}
                    <span className="sr-only">{words}</span>
                  </SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

function Opinions({ counted }: { counted?: ArticleFeedback }) {
  const t = useTranslations("articles");
  const locale = useLocale();
  if (!counted) return <span className="text-muted">{t("noOpinion")}</span>;
  const { helpful, notHelpful } = counted;
  return (
    <span className="grid justify-items-start gap-1">
      {t("counted", { yes: formatNumber(helpful, locale), no: formatNumber(notHelpful, locale) })}
      {notHelpful > helpful && <Badge tone="warning">{t("improve")}</Badge>}
    </span>
  );
}
