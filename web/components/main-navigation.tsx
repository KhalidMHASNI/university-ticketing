"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { currentHref, type navigation } from "@/lib/navigation";

/** Tabs of the sheet below: the current one is joined to it. */
export function MainNavigation({ links }: { links: ReturnType<typeof navigation> }) {
  const t = useTranslations("nav");
  const current = currentHref(
    links.map(({ href }) => href),
    usePathname(),
  );
  return (
    <nav aria-label={t("label")}>
      <ul className="flex flex-wrap gap-1">
        {links.map(({ item, href }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={href === current ? "page" : undefined}
              className="block rounded-t-md px-3 py-2.5 text-white hover:bg-carbon-deep aria-[current]:bg-white aria-[current]:font-bold aria-[current]:text-carbon sm:px-5"
            >
              {t(item)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
