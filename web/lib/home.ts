import { api, type Entity, type Result, type Role, type Ticket, type TicketPage, type User } from "./api";
import type { components } from "./api-schema";
import type { Stats } from "./stats";

export type Article = components["schemas"]["Article"];

/**
 * What a figure or a list of the home page stands for. The API and the page of tickets take the same parameters,
 * so a figure and the list behind it always agree.
 */
export const views = {
  overdue: "overdue=true&sort=DUE",
  neededBeforeDue: "neededBeforeDue=true&sort=NEEDED",
  unassigned: "status=NEW&assignee=none&sort=PRIORITY",
  assignedToMe: "status=IN_PROGRESS&assignee=me&sort=DUE",
  waiting: "status=WAITING",
  dueNew: "status=NEW&sort=DUE",
  dueInProgress: "status=IN_PROGRESS&sort=DUE",
  mine: "mine=true",
  mineWaiting: "mine=true&status=WAITING",
  mineNew: "mine=true&status=NEW",
  mineInProgress: "mine=true&status=IN_PROGRESS",
} as const;

const tickets = (view: keyof typeof views) => api<TicketPage>(`/api/tickets?${views[view]}`);

/** Several pages of tickets as one list. Without one of them the list would be wrong. */
function join(pages: Result<TicketPage>[], compare: (a: Ticket, b: Ticket) => number): Result<Ticket[]> {
  const items: Ticket[] = [];
  for (const page of pages) {
    if (!page.ok) return page;
    items.push(...page.data.items);
  }
  return { ok: true, data: items.sort(compare) };
}

const byDue = (a: Ticket, b: Ticket) => Date.parse(a.dueAt) - Date.parse(b.dueAt);
const byUpdate = (a: Ticket, b: Ticket) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt);

export type StaffData = Awaited<ReturnType<typeof loadStaffHome>>;

/** Everything at once; each part can fail by itself. The statistics count overdue and waiting tickets as the list does. */
export async function loadStaffHome(role: Role) {
  const isAdmin = role === "ADMIN";
  const [needed, unassigned, assignedToMe, dueNew, dueInProgress, stats, entities, users] = await Promise.all([
    tickets("neededBeforeDue"),
    tickets("unassigned"),
    tickets("assignedToMe"),
    tickets("dueNew"),
    tickets("dueInProgress"),
    api<Stats>("/api/stats?days=14"),
    isAdmin ? api<Entity[]>("/api/entities") : null,
    isAdmin ? api<User[]>("/api/users") : null,
  ]);
  const listed = (page: Result<TicketPage>) => (page.ok ? page.data.totalItems : null);
  return {
    /** Null when it could not be had */
    attention: {
      overdue: stats.ok ? stats.data.overdue : null,
      unassigned: listed(unassigned),
      assignedToMe: listed(assignedToMe),
      waiting: stats.ok ? stats.data.waiting : null,
    },
    needed,
    due: join([dueNew, dueInProgress], byDue),
    stats,
    setup: entities?.ok && users?.ok ? setup(entities.data, users.data) : null,
    /** There is nothing to show yet: only the first steps make sense */
    unused: stats.ok && stats.data.byStatus.every(({ count }) => count === 0),
  };
}

/** What an admin has to do before anyone can open a ticket, and who is waiting for them. */
export function setup(entities: Entity[], users: Pick<User, "role" | "entity">[]) {
  const requesters = users.filter(({ role }) => role === "REQUESTER");
  const steps = { entity: entities.length > 0, person: requesters.some(({ entity }) => entity) };
  return { steps, ready: steps.entity && steps.person, unattached: requesters.filter(({ entity }) => !entity).length };
}

export type RequesterData = Awaited<ReturnType<typeof loadRequesterHome>>;

/** `tickets` is null for someone without an entity, who cannot have any. */
export async function loadRequesterHome(entity: Entity | null) {
  const [articles, pages] = await Promise.all([
    api<Article[]>("/api/articles"),
    entity && Promise.all([tickets("mineWaiting"), tickets("mineNew"), tickets("mineInProgress")]),
  ]);
  return {
    articles,
    tickets: pages && { waiting: pages[0], open: join([pages[1], pages[2]], byUpdate) },
  };
}
