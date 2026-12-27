import type { Role } from "./api";

// Every section of the app. A page that is not built yet still has its address here, so that links agree.
const paths = {
  home: "/home",
  tickets: "/tickets",
  newTicket: "/tickets/new",
  board: "/board",
  stats: "/stats",
  help: "/help",
  notifications: "/notifications",
  assistant: "/assistant",
  entities: "/admin/entities",
  users: "/admin/users",
  workload: "/admin/workload",
  templates: "/admin/templates",
  announcements: "/admin/announcements",
  articles: "/admin/articles",
  services: "/admin/services",
  calendar: "/admin/calendar",
  sla: "/admin/sla",
  audit: "/admin/audit",
} as const;

type Item = keyof typeof paths;

const staff: Item[] = ["home", "tickets", "board", "stats", "help"];
const administration: Item[] = ["entities", "users", "workload", "services", "templates", "announcements", "articles", "calendar", "sla", "audit"];

const items: Record<Role, Item[]> = {
  REQUESTER: ["home", "tickets", "newTicket", "help"],
  AGENT: staff,
  ADMIN: [...staff, ...administration],
};

export type NavigationLink = ReturnType<typeof navigation>[number];

/** Without a role, when the API does not say who is there: what everybody has. */
export function navigation(role?: Role) {
  const known: Item[] = role ? items[role] : ["home", "tickets", "help"];
  return known.map((item) => ({ item, href: paths[item], admin: administration.includes(item) }));
}

/** For the menus and the palette, not the bars. Only there with MCP_URL: see lib/env.ts. */
export const assistantLink: NavigationLink = { item: "assistant", href: paths.assistant, admin: false };

/** The most specific link that contains the page, so that /tickets/new does not also mark /tickets. */
export function currentHref(hrefs: string[], pathname: string): string | undefined {
  return hrefs
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
}
