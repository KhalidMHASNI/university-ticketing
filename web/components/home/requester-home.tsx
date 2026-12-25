import { useLocale, useTranslations } from "next-intl";
import { NoEntityNotice } from "@/components/no-entity-notice";
import { Part } from "@/components/part";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkPending } from "@/components/ui/link-pending";
import { Panel } from "@/components/ui/panel";
import { Link } from "@/i18n/navigation";
import { formatNumber } from "@/lib/format";
import { type RequesterData, views } from "@/lib/home";
import { TicketList } from "./ticket-list";

const SHOWN = 6;
const titles = { fr: "titleFr", ar: "titleAr", en: "titleEn" } as const;

export function RequesterHome({ hasEntity, tickets, articles }: RequesterData & { hasEntity: boolean }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const more = (count: number, href: string) =>
    count > SHOWN && (
      <Link href={href} className="link py-1 text-sm">
        {t("requester.all")}
        <LinkPending />
      </Link>
    );
  return (
    <>
      {!hasEntity && <NoEntityNotice />}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {hasEntity && (
          <div className="grid gap-6">
            <Part result={tickets.waiting}>
              {({ items, totalItems }) =>
                totalItems > 0 && (
                  <Panel
                    flush
                    title={t("requester.waiting", { count: totalItems, n: formatNumber(totalItems, locale) })}
                    description={t("requester.waitingText")}
                    actions={more(totalItems, `/tickets?${views.mineWaiting}`)}
                    className="border-t-3 border-waiting"
                  >
                    <TicketList tickets={items.slice(0, SHOWN)} />
                  </Panel>
                )
              }
            </Part>
            <Part result={tickets.open}>
              {(open) => (
                <Panel flush title={t("requester.open")} description={t("requester.openText")} actions={more(open.length, `/tickets?${views.mine}`)}>
                  {open.length === 0 ? (
                    <EmptyState title={t("requester.none")} text={t("requester.noneText")}>
                      <ButtonLink href={`/tickets?${views.mine}`}>{t("requester.past")}</ButtonLink>
                    </EmptyState>
                  ) : (
                    <TicketList tickets={open.slice(0, SHOWN)} />
                  )}
                </Panel>
              )}
            </Part>
          </div>
        )}
        <Part result={articles}>
          {(list) =>
            list.length > 0 && (
              <Panel
                flush
                title={t("articles.title")}
                description={t("articles.text")}
                actions={
                  <Link href="/help" className="link py-1 text-sm">
                    {t("articles.all")}
                  </Link>
                }
              >
                <ul className="border-t border-line">
                  {list.slice(0, 4).map((article) => (
                    <li key={article.id} className="border-b border-line last:border-0">
                      <Link href={`/help/${article.id}`} prefetch={false} className="flex min-h-11 items-center gap-3 px-5 py-2.5 transition-colors hover:bg-hover hover:text-accent focus-visible:-outline-offset-2">
                        <Icon name="book" className="size-4.5 text-muted" />
                        <bdi className="min-w-0 wrap-break-word">{article[titles[locale]]}</bdi>
                        <LinkPending />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            )
          }
        </Part>
      </div>
    </>
  );
}
