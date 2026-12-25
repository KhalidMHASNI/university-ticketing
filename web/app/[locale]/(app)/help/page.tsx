import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Form from "next/form";
import { notFound } from "next/navigation";
import { FailureMessage } from "@/components/failure-message";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { LinkPending } from "@/components/ui/link-pending";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Tabs } from "@/components/ui/tabs";
import { Link } from "@/i18n/navigation";
import { api, type Article, getMe } from "@/lib/api";
import { categoryValues } from "@/lib/api-schema";
import { formatNumber } from "@/lib/format";
import { helpSearch, parseHelpQuery, SEARCH_LENGTH, searchArticles } from "@/lib/help-query";
import { inLanguage } from "@/lib/languages";
import { parseText } from "@/lib/plain-text";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("help");
  return { title: t("title") };
}

export default async function HelpPage({ searchParams }: PageProps<"/[locale]/help">) {
  const query = parseHelpQuery(await searchParams);
  if (!query) notFound();
  const [me, result] = await Promise.all([getMe(), api<Article[]>("/api/articles")]);
  if (!me.ok) return <FailureMessage failure={me.failure} />;
  if (!result.ok) return <FailureMessage failure={result.failure} />;

  const t = await getTranslations();
  const locale = await getLocale();
  const found = searchArticles(result.data, query.q);
  // Administrators see which words led nowhere. The page does not depend on whether they were counted.
  if (query.q && !query.category && found.length === 0) {
    await api("/api/missed-searches", { method: "POST", body: { words: query.q } });
  }
  const articles = query.category ? found.filter(({ category }) => category === query.category) : found;
  const filtered = Boolean(query.q || query.category);
  const groups = categoryValues
    .map((category) => ({ category, articles: articles.filter((article) => article.category === category) }))
    .filter((group) => group.articles.length > 0);
  return (
    <>
      <PageHeader title={t("help.title")} description={t(me.data.role === "REQUESTER" ? "help.intro" : "help.introStaff")} />

      <Form action={`/${locale}/help`} role="search" className="mb-4 flex max-w-2xl items-end gap-2">
        <Input
          name="q"
          type="search"
          icon="search"
          label={t("help.search")}
          placeholder={t("help.placeholder")}
          maxLength={SEARCH_LENGTH}
          defaultValue={query.q}
          className="grow"
        />
        {query.category && <input type="hidden" name="category" value={query.category} />}
        <button className="button">{t("help.submit")}</button>
      </Form>
      <Tabs
        label={t("help.categories")}
        items={[
          { href: `/help${helpSearch({ q: query.q })}`, label: t("help.all"), count: formatNumber(found.length, locale), current: !query.category },
          ...categoryValues.map((category) => ({
            href: `/help${helpSearch({ q: query.q, category })}`,
            label: t(`categories.${category}`),
            count: formatNumber(found.filter((article) => article.category === category).length, locale),
            current: category === query.category,
          })),
        ]}
      />
      <p role="status" className="mt-4 mb-2 text-sm text-muted">
        {t("help.count", { count: articles.length, n: formatNumber(articles.length, locale) })}
      </p>

      {articles.length === 0 ? (
        <Panel flush>
          <EmptyState
            icon={filtered ? "search" : "book"}
            title={t(filtered ? "help.noMatch" : "help.none")}
            text={filtered ? t("help.noMatchText") : undefined}
          >
            {filtered && <ButtonLink href="/help">{t("help.clear")}</ButtonLink>}
            {me.data.role === "REQUESTER" && (
              <ButtonLink href={`/tickets/new${helpSearch({ category: query.category })}`} icon="plus">
                {t("help.openTicket")}
              </ButtonLink>
            )}
          </EmptyState>
        </Panel>
      ) : (
        <div className="items-start gap-6 lg:columns-2">
          {groups.map(({ category, articles }) => (
            <Panel key={category} flush title={t(`categories.${category}`)} className="mb-6 break-inside-avoid">
              <ul className="border-t border-line">
                {articles.map((article) => (
                  <li key={article.id} className="border-b border-line last:border-0">
                    <Link
                      href={`/help/${article.id}`}
                      className="group flex items-center gap-4 px-5 py-3 transition-colors hover:bg-hover focus-visible:-outline-offset-2"
                    >
                      <span className="min-w-0 grow">
                        <span className="block font-semibold [overflow-wrap:anywhere] group-hover:text-accent">
                          <bdi>{inLanguage(article, "title", locale)}</bdi>
                          <LinkPending />
                        </span>
                        <span className="line-clamp-2 text-sm text-muted">{firstWords(inLanguage(article, "body", locale))}</span>
                      </span>
                      <Icon name="next" className="size-4 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}

function firstWords(body: string): string {
  const [first] = parseText(body);
  return first?.type === "list" ? first.items.join(" ") : (first?.text ?? "");
}
