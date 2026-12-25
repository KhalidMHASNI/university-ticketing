"use client";

import { useTranslations } from "next-intl";
import { Icon, type IconName } from "@/components/ui/icon";
import { LinkPending } from "@/components/ui/link-pending";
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

/** The whole navigation, for the side of a wide screen and the drawer of a narrow one. */
export function MainNavigation({ links }: { links: NavigationLink[] }) {
  const t = useTranslations("nav");
  const current = useCurrent(links);
  const list = (admin: boolean) => (
    <ul className="grid gap-0.5">
      {links
        .filter((link) => link.admin === admin)
        .map(({ item, href }) => (
          <li key={href}>
            <Link
              href={href}
              title={t(item)}
              aria-current={href === current ? "page" : undefined}
              className="group relative flex min-h-9 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted transition-colors hover:bg-hover hover:text-ink aria-[current]:bg-surface aria-[current]:text-ink pointer-coarse:min-h-11"
            >
              {/* The lamp of the section one is in */}
              <span className="absolute inset-y-2 start-0 w-0.75 origin-center scale-y-0 rounded-full bg-accent transition-transform group-aria-[current]:scale-y-100" />
              <Icon name={navigationIcons[item]} className="size-4.5 group-aria-[current]:text-accent" />
              <span className="truncate collapsed:lg:sr-only">{t(item)}</span>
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
          <h2 className="mt-6 mb-1.5 truncate px-3 text-sm font-medium tracking-normal text-muted collapsed:lg:mx-3 collapsed:lg:h-px collapsed:lg:bg-line collapsed:lg:px-0 collapsed:lg:text-transparent">
            {t("administration")}
          </h2>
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
    <nav aria-label={t("shortcuts")} className="console fixed inset-x-0 bottom-0 z-20 pb-[env(safe-area-inset-bottom)] shadow-panel lg:hidden">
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
