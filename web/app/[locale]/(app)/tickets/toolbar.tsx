import { useLocale, useTranslations } from "next-intl";
import Form from "next/form";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { Input } from "@/components/ui/field";
import { LinkPending } from "@/components/ui/link-pending";
import { Menu } from "@/components/ui/menu";
import { Tabs } from "@/components/ui/tabs";
import { Link } from "@/i18n/navigation";
import type { Entity, Person, Ticket, User } from "@/lib/api";
import { categoryValues, priorityValues, statusValues } from "@/lib/api-schema";
import { entityName } from "@/lib/entity-name";
import { inLanguage } from "@/lib/languages";
import {
  extraFilters,
  sortValues,
  type TicketFilters,
  type TicketQuery,
  ticketsHref,
  ticketViews,
} from "@/lib/ticket-query";

type Service = NonNullable<Ticket["service"]>;

interface ToolbarProps {
  query: TicketQuery;
  user: User;
  entities: Entity[];
  agents: Person[];
  services: Service[];
  /** On the board the columns are the status */
  path?: "/tickets" | "/board";
}

/** Views, search, filters. Everything is a link or a form that changes the address, so all of it works without JavaScript. */
export function Toolbar({ query, user, entities, agents, services, path = "/tickets" }: ToolbarProps) {
  const t = useTranslations();
  const locale = useLocale();
  const isRequester = user.role === "REQUESTER";
  const isBoard = path === "/board";
  const href = (changes: Partial<TicketQuery>) => ticketsHref({ ...query, page: 1, ...changes }, path);
  const active = extraFilters(query, isRequester);

  const people = [
    { value: "me", label: t("ticketList.me") },
    { value: "none", label: t("tickets.nobody") },
    ...agents.filter(({ id }) => id !== user.id).map(({ id, name }) => ({ value: id, label: name })),
  ];
  const places = entities.map((entity) => ({ value: entity.id, label: entityName(entity, locale) }));
  const catalogue = services.map((service) => ({ value: service.id, label: inLanguage(service, "name", locale) }));
  const nameOf = (options: { value: string; label: string }[], value?: string) =>
    options.find((option) => option.value === value)?.label ?? t("ticketList.unknown");

  const chips: Record<keyof TicketFilters, () => { label: string; value?: string }> = {
    q: () => ({ label: t("ticketList.search"), value: query.q }),
    status: () => ({ label: t("tickets.status"), value: t(`statuses.${query.status!}`) }),
    priority: () => ({ label: t("tickets.priority"), value: t(`priorities.${query.priority!}`) }),
    category: () => ({ label: t("tickets.category"), value: t(`categories.${query.category!}`) }),
    serviceId: () => ({ label: t("serviceChoice.service"), value: nameOf(catalogue, query.serviceId) }),
    entityId: () => ({ label: t("tickets.entity"), value: nameOf(places, query.entityId) }),
    assignee: () => ({ label: t("tickets.assignee"), value: nameOf(people, query.assignee) }),
    mine: () => ({ label: t("ticketList.views.mine") }),
    overdue: () => ({ label: t("ticketList.overdue") }),
    neededBeforeDue: () => ({ label: t("needed.filter") }),
    mainNumber: () => ({ label: t("linked.linkedTo"), value: t("ticketList.number", { number: query.mainNumber! }) }),
  };

  // The rest of the address, which a search keeps
  const kept = { ...query, q: undefined, page: undefined };
  return (
    <div className="mb-4 grid gap-3">
      <Tabs
        label={t("ticketList.viewsLabel")}
        items={ticketViews(query, isRequester).map((item) => ({
          href: ticketsHref(item.query, path),
          label: t(`ticketList.views.${item.view}`),
          current: item.current,
        }))}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Form action={`/${locale}${path}`} role="search" className="flex min-w-0 grow gap-2 sm:max-w-sm sm:basis-72">
          <Input
            name="q"
            type="search"
            icon="search"
            label={t("ticketList.search")}
            labelHidden
            placeholder={t("ticketList.searchHint")}
            maxLength={100}
            defaultValue={query.q}
            className="grow"
          />
          {Object.entries(kept).map(([name, value]) => value && <input key={name} type="hidden" name={name} value={String(value)} />)}
          <button className="button-secondary">{t("ticketList.searchSubmit")}</button>
        </Form>

        <div role="group" aria-label={t("tickets.filters")} className="flex flex-wrap gap-1">
          {!isBoard && (
            <Choice label={t("tickets.status")} name="status" query={query} href={href} options={statusValues.map((value) => ({ value, label: t(`statuses.${value}`) }))} />
          )}
          <Choice label={t("tickets.priority")} name="priority" query={query} href={href} options={priorityValues.toReversed().map((value) => ({ value, label: t(`priorities.${value}`) }))} />
          <Choice label={t("tickets.category")} name="category" query={query} href={href} options={categoryValues.map((value) => ({ value, label: t(`categories.${value}`) }))} />
          <Choice label={t("serviceChoice.service")} name="serviceId" query={query} href={href} options={catalogue} />
          {!isRequester && (
            <>
              <Choice label={t("tickets.entity")} name="entityId" query={query} href={href} options={places} />
              <Choice label={t("tickets.assignee")} name="assignee" query={query} href={href} options={people} />
            </>
          )}
          <Link
            href={href({ overdue: query.overdue ? undefined : true })}
            aria-current={query.overdue ? "true" : undefined}
            className="button-quiet px-2.5 aria-[current]:bg-accent-soft aria-[current]:text-ink"
          >
            {t("ticketList.overdueOnly")}
            {query.overdue && <Icon name="check" className="size-4" />}
            <LinkPending />
          </Link>
        </div>

      </div>

      {active.length > 0 && (
        <ul aria-label={t("ticketList.active")} className="flex flex-wrap items-center gap-2">
          {active.map((name) => {
            const { label, value } = chips[name]();
            return (
              <li key={name} className="min-w-0">
                <Link
                  href={href({ [name]: undefined })}
                  className="inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-sm bg-accent-soft px-2 text-sm text-ink transition-colors hover:bg-hover pointer-coarse:min-h-11"
                >
                  <span className="min-w-0 truncate">
                    {value === undefined ? (
                      label
                    ) : (
                      <>
                        {t("ticketList.chip", { name: label })} <bdi className="font-semibold">{value}</bdi>
                      </>
                    )}
                  </span>
                  <Icon name="close" className="size-3.5" />
                  <span className="sr-only">{t("ticketList.remove")}</span>
                  <LinkPending />
                </Link>
              </li>
            );
          })}
          <li>
            <Link href={href(Object.fromEntries(active.map((name) => [name, undefined])))} className="link text-sm">
              {t("tickets.clear")}
              <LinkPending />
            </Link>
          </li>
        </ul>
      )}
    </div>
  );
}

/** The active services, and the one of the filter if it is no longer active: a ticket that was found knows its name. */
export function servicesWith(active: Service[], tickets: Ticket[], { serviceId }: TicketQuery): Service[] {
  const old = active.every(({ id }) => id !== serviceId) && tickets.find(({ service }) => service?.id === serviceId)?.service;
  return old ? [...active, old] : active;
}

export function SortMenu({ query }: { query: TicketQuery }) {
  const t = useTranslations("ticketList");
  const { sort: current = "UPDATED" } = query;
  return (
    <MenuOfLinks
      icon="sort"
      label={t("sortedBy", { name: t(`sorts.${current}`) })}
      items={sortValues.map((sort) => ({
        href: ticketsHref({ ...query, page: 1, sort: sort === "UPDATED" ? undefined : sort }),
        label: t(`sorts.${sort}`),
        current: sort === current,
      }))}
    />
  );
}

interface ChoiceProps {
  label: string;
  name: "status" | "priority" | "category" | "serviceId" | "entityId" | "assignee";
  query: TicketQuery;
  href: (changes: Partial<TicketQuery>) => string;
  options: { value: string; label: string }[];
}

function Choice({ label, name, query, href, options }: ChoiceProps) {
  const t = useTranslations("ticketList");
  if (options.length === 0) return null;
  return (
    <MenuOfLinks
      label={label}
      items={[{ value: undefined, label: t("any") }, ...options].map((option) => ({
        href: href({ [name]: option.value }),
        label: option.label,
        current: query[name] === option.value,
      }))}
    />
  );
}

interface MenuOfLinksProps {
  label: string;
  icon?: IconName;
  items: { href: string; label: string; current: boolean }[];
}

function MenuOfLinks({ label, icon, items }: MenuOfLinksProps): ReactNode {
  return (
    <Menu
      label={label}
      icon={icon}
      className="button-quiet px-2.5"
      menuClassName="max-h-80 min-w-48 max-w-[min(24rem,calc(100vw-2rem))] overflow-y-auto"
      button={
        <>
          <span aria-hidden="true">{label}</span>
          <Icon name="down" className="size-4" />
        </>
      }
    >
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={item.current ? "true" : undefined} className="menu-item">
          <bdi className="grow">{item.label}</bdi>
          {item.current && <Icon name="check" className="size-4 text-accent" />}
          <LinkPending />
        </Link>
      ))}
    </Menu>
  );
}
