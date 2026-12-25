import { useLocale, useTranslations } from "next-intl";
import Form from "next/form";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/field";
import { LinkPending } from "@/components/ui/link-pending";
import { Panel } from "@/components/ui/panel";
import { Link } from "@/i18n/navigation";
import type { Requester } from "@/lib/api";
import { entityName } from "@/lib/entity-name";

/** What the API takes, and how many people it gives */
export const NAME_LENGTH = 100;
const MOST = 20;

interface RequesterSearchProps {
  name: string;
  /** Null before anything was searched */
  found: Requester[] | null;
  /** What the address already says about the ticket: it stays there */
  category?: string;
}

/** The first step for an agent with somebody on the phone: whose ticket it is. */
export function RequesterSearch({ name, found, category }: RequesterSearchProps) {
  const t = useTranslations("forCaller");
  const locale = useLocale();
  return (
    <>
      <Form action={`/${locale}/tickets/new`} role="search" className="mb-6 flex max-w-2xl items-end gap-2">
        <Input name="name" type="search" icon="search" label={t("name")} maxLength={NAME_LENGTH} defaultValue={name} required className="grow" />
        {category && <input type="hidden" name="category" value={category} />}
        <button className="button">{t("search")}</button>
      </Form>
      {found && (
        <Panel flush className="max-w-2xl">
          <p role="status" className={found.length > 0 ? "px-5 py-3 text-sm text-muted" : "sr-only"}>
            {found.length === MOST ? t("tooMany") : t("found", { count: found.length, n: String(found.length) })}
          </p>
          {found.length === 0 ? (
            <EmptyState icon="search" title={t("nobody")} text={t("nobodyText")} />
          ) : (
            <ul className="border-t border-line">
              {found.map((person) => (
                <li key={person.id} className="border-b border-line last:border-0">
                  <Link
                    href={`/tickets/new?${new URLSearchParams({ for: person.id, ...(category && { category }) })}`}
                    prefetch={false}
                    className="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-hover focus-visible:-outline-offset-2"
                  >
                    <Avatar name={person.name} className="size-8 text-xs" />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <bdi className="block font-semibold group-hover:text-accent">{person.name}</bdi>
                      <span className="block text-sm text-muted">{entityName(person.entity, locale)}</span>
                    </span>
                    <LinkPending />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </>
  );
}
