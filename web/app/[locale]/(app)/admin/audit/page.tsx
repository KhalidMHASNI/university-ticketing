import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Form from "next/form";
import { notFound } from "next/navigation";
import { FailureMessage } from "@/components/failure-message";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Panel } from "@/components/ui/panel";
import { Tabs } from "@/components/ui/tabs";
import { adminApi } from "@/lib/admin";
import type { Article, AuditEntry, AuditPage as Page, Entity, ManagedUser, Service, Template } from "@/lib/api";
import { describeAudit } from "@/lib/audit";
import { entityName } from "@/lib/entity-name";
import { isTicketNumber } from "@/lib/form";
import { formatDay, isolate } from "@/lib/format";
import { inLanguage } from "@/lib/languages";
import { toMoroccanClock } from "@/lib/moroccan-time";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("audit");
  return { title: t("title") };
}

export default async function AuditPage({ searchParams }: PageProps<"/[locale]/admin/audit">) {
  const { page = "1", view, ticket = "" } = await searchParams;
  if (typeof page !== "string" || !/^[1-9]\d{0,5}$/.test(page)) notFound();
  const reads = view === "reads";
  // The form sends an empty number for all tickets
  if (typeof ticket !== "string" || (ticket && !isTicketNumber(ticket))) notFound();
  const query = new URLSearchParams({ page: String(Number(page) - 1), ...(reads && ticket && { ticket }) });
  const log = await adminApi<Page>(`/api/audit${reads ? "/reads" : ""}?${query}`);
  if (!log.ok) return <FailureMessage failure={log.failure} />;

  const t = await getTranslations();
  const locale = await getLocale();
  const { items, totalItems, totalPages } = log.data;
  const names = items.length > 0 && !reads ? await loadNames(locale) : new Map<string, string>();
  const days = Map.groupBy(items, ({ at }) => toMoroccanClock(at).slice(0, 10));

  const describe = (entry: AuditEntry) => {
    const actor = isolate(entry.actor.name);
    const known = describeAudit(entry);
    if (!known) return t("audit.sentences.unknown", { actor });
    const { sentence, id, number } = known;
    if (number) return t(`audit.sentences.${sentence}`, { actor, number });
    const name = id && names.get(id.toLowerCase());
    return name && t.has(`audit.about.${sentence}` as "audit.about.entityChanged")
      ? t(`audit.about.${sentence}` as "audit.about.entityChanged", { actor, name: isolate(name) })
      : t(`audit.sentences.${sentence}`, { actor });
  };

  const path = `/admin/audit?${new URLSearchParams({ ...(reads && { view: "reads" }), ...(ticket && { ticket }) })}`;

  return (
    <>
      <PageHeader title={t("audit.title")} description={t(reads ? "audit.introReads" : "audit.intro")} />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <Tabs
          label={t("audit.title")}
          items={[
            { href: "/admin/audit", label: t("audit.changes"), current: !reads },
            { href: "/admin/audit?view=reads", label: t("audit.reads"), current: reads },
          ]}
        />
        {reads && (
          <Form action={`/${locale}/admin/audit`} role="search" className="flex items-end gap-2">
            <input type="hidden" name="view" value="reads" />
            <Input name="ticket" label={t("audit.ticket")} inputMode="numeric" pattern="[1-9][0-9]*" maxLength={10} defaultValue={ticket} />
            <button className="button">{t("help.submit")}</button>
          </Form>
        )}
      </div>
      {items.length === 0 ? (
        <Panel flush>
          {totalItems > 0 ? (
            <EmptyState icon="audit" title={t("tickets.beyond")}>
              <ButtonLink href={path}>{t("tickets.firstPage")}</ButtonLink>
            </EmptyState>
          ) : (
            <EmptyState icon="audit" title={t("audit.none")} text={reads ? undefined : t("audit.noneText")} />
          )}
        </Panel>
      ) : (
        <div className="grid gap-6">
          {[...days].map(([day, entries]) => (
            <Panel key={day} flush title={formatDay(entries[0]!.at, locale)}>
              <ol className="border-t border-line">
                {entries.map((entry) => (
                  <li key={entry.id} className="border-b border-line px-5 py-2.5 last:border-0">
                    <details>
                      <summary className="flex list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-sm">
                        <time dateTime={entry.at} className="w-12 text-sm text-muted">
                          {toMoroccanClock(entry.at).slice(11)}
                        </time>
                        <Avatar name={entry.actor.name} className="size-6 text-xs" />
                        <span className="min-w-0 grow basis-48 [overflow-wrap:anywhere]">{describe(entry)}</span>
                        <span className="text-sm font-medium text-accent">{t("audit.raw")}</span>
                      </summary>
                      <dl className="fields mt-2 mb-1 rounded-md bg-sunken p-4 text-sm sm:grid-cols-2">
                        <Raw name={t("audit.request")} value={`${entry.method} ${entry.path}`} />
                        <Raw name={t("audit.at")} value={entry.at} />
                        <Raw name={t("audit.account")} value={entry.actor.id} />
                        <Raw name={t("audit.entry")} value={String(entry.id)} />
                      </dl>
                    </details>
                  </li>
                ))}
              </ol>
            </Panel>
          ))}
        </div>
      )}
      <Pagination page={Number(page)} totalPages={totalPages} href={(page) => `${path}&page=${page}`} />
    </>
  );
}

function Raw({ name, value }: { name: string; value: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd className="font-medium break-all">
        <bdi>{value}</bdi>
      </dd>
    </div>
  );
}

/** What the things in the log are called now. Without a list, or for something deleted, the sentences do without a name. */
async function loadNames(locale: Awaited<ReturnType<typeof getLocale>>): Promise<Map<string, string>> {
  const [entities, users, templates, articles, services] = await Promise.all([
    adminApi<Entity[]>("/api/entities"),
    adminApi<ManagedUser[]>("/api/users"),
    adminApi<Template[]>("/api/templates"),
    adminApi<Article[]>("/api/articles"),
    adminApi<Service[]>("/api/services?all=true"),
  ]);
  return new Map([
    ...(entities.ok ? entities.data.map((entity) => [entity.id, entityName(entity, locale)] as const) : []),
    ...(users.ok ? users.data.map(({ id, name }) => [id, name] as const) : []),
    ...(templates.ok ? templates.data.map(({ id, title }) => [id, title] as const) : []),
    ...(articles.ok ? articles.data.map((article) => [article.id, inLanguage(article, "title", locale)] as const) : []),
    ...(services.ok ? services.data.map((service) => [service.id, inLanguage(service, "name", locale)] as const) : []),
  ]);
}
