"use client";

import { useTranslations } from "next-intl";
import { Icon, type IconName } from "@/components/ui/icon";
import { LinkPending } from "@/components/ui/link-pending";
import { Menu } from "@/components/ui/menu";
import { Link, usePathname } from "@/i18n/navigation";
import { currentHref, type NavigationLink } from "@/lib/navigation";

export const navigationIcons: Record<NavigationLink["item"], IconName> = {
  home: "home",
  tickets: "ticket",
  newTicket: "plus",
  board: "board",
  stats: "stats",
  help: "help",
  notifications: "bell",
  assistant: "assistant",
  entities: "building",
  users: "users",
  workload: "checklist",
  templates: "reply",
  announcements: "megaphone",
  articles: "book",
  services: "services",
  calendar: "calendar",
  sla: "clock",
  audit: "audit",
};

function useCurrent(links: NavigationLink[]) {
  return currentHref(
    links.map(({ href }) => href),
    usePathname(),
  );
}

/** On a wide screen, in the bar at the top. The pages of the administrator are behind one button. */
export function TopNavigation({ links }: { links: NavigationLink[] }) {
  const t = useTranslations("nav");
  const current = useCurrent(links);
  const pages = links.filter(({ admin }) => !admin);
  const administration = links.filter(({ admin }) => admin);
  const inside = administration.find(({ href }) => href === current);
  return (
    <nav aria-label={t("label")} className="flex self-stretch">
      <ul className="flex">
        {pages.map(({ item, href }) => (
          <li key={href} className="flex">
            <Link href={href} aria-current={href === current ? "page" : undefined} className="top-link">
              {t(item)}
              <LinkPending />
            </Link>
          </li>
        ))}
      </ul>
      {administration.length > 0 && (
        <Menu
          label={t("administration")}
          className={`top-link ${inside ? "top-link-current" : ""}`}
          menuClassName="w-64"
          button={
            <>
              <span aria-hidden="true">{t("administration")}</span>
              <Icon name="down" className="size-4" />
            </>
          }
        >
          {administration.map(({ item, href }) => (
            <Link key={href} href={href} aria-current={href === current ? "page" : undefined} className="menu-item aria-[current]:font-semibold">
              <Icon name={navigationIcons[item]} className="size-4.5 text-muted" />
              {t(item)}
              <LinkPending />
            </Link>
          ))}
        </Menu>
      )}
    </nav>
  );
}

/** The whole navigation, for the drawer of a narrow screen. */
export function MainNavigation({ links }: { links: NavigationLink[] }) {
  const t = useTranslations("nav");
  const current = useCurrent(links);
  const list = (admin: boolean) => (
    <ul className="grid">
      {links
        .filter((link) => link.admin === admin)
        .map(({ item, href }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={href === current ? "page" : undefined}
              className="menu-item aria-[current]:bg-accent-soft aria-[current]:font-semibold aria-[current]:text-accent"
            >
              <Icon name={navigationIcons[item]} className="size-4.5" />
              <span className="truncate">{t(item)}</span>
              <LinkPending />
            </Link>
          </li>
        ))}
    </ul>
  );
  return (
    <nav aria-label={t("label")}>
      {list(false)}
      {links.some(({ admin }) => admin) && (
        <>
          <h2 className="mt-5 mb-1 border-t border-line px-2.5 pt-3 text-sm">{t("administration")}</h2>
          {list(true)}
        </>
      )}
    </nav>
  );
}

/** The four most used sections, under the thumb. Everything is in the drawer, which `children` opens. */
export function BottomNavigation({ links, children }: { links: NavigationLink[]; children: React.ReactNode }) {
  const t = useTranslations("nav");
  const current = useCurrent(links);
  return (
    <nav aria-label={t("shortcuts")} className="fixed inset-x-0 bottom-0 z-20 low:static border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid max-w-lg auto-cols-fr grid-flow-col">
        {links.slice(0, 4).map(({ item, href }) => (
          <li key={href}>
            <Link href={href} aria-current={href === current ? "page" : undefined} className="bottom-link">
              <Icon name={navigationIcons[item]} className="size-5" />
              <span className="w-full truncate text-center">{t(item === "newTicket" || item === "help" || item === "board" ? `short.${item}` : item)}</span>
              <LinkPending />
            </Link>
          </li>
        ))}
        <li>{children}</li>
      </ul>
    </nav>
  );
}
