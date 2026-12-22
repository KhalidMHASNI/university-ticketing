import type { Role } from "./api";

const paths = {
  home: "/home",
  tickets: "/tickets",
  newTicket: "/tickets/new",
  entities: "/admin/entities",
  users: "/admin/users",
} as const;

type Item = keyof typeof paths;

const items: Record<Role, Item[]> = {
  REQUESTER: ["home", "tickets", "newTicket"],
  AGENT: ["home", "tickets"],
  ADMIN: ["home", "tickets", "entities", "users"],
};

export function navigation(role: Role) {
  return items[role].map((item) => ({ item, href: paths[item] }));
}

/** The most specific link that contains the page, so that /tickets/new does not also mark /tickets. */
export function currentHref(hrefs: string[], pathname: string): string | undefined {
  return hrefs
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
}
