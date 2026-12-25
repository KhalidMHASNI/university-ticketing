import { categoryValues, componentsParametersSortValues, priorityValues, statusValues } from "./api-schema";
import { isTicketNumber, isUuid } from "./form";
import type { Priority, Status, Ticket } from "./api";

export const sortValues = componentsParametersSortValues as readonly Sort[];
export type Sort = "UPDATED" | "CREATED" | "DUE" | "NEEDED" | "PRIORITY";

export interface TicketFilters {
  q?: string;
  status?: Status;
  priority?: Priority;
  category?: Ticket["category"];
  /** Also one that is no longer offered */
  serviceId?: string;
  entityId?: string;
  /** A user id, "me" or "none" */
  assignee?: string;
  /** Opened by the user */
  mine?: boolean;
  overdue?: boolean;
  /** Needed sooner than it is due */
  neededBeforeDue?: boolean;
  /** Linked to this main ticket */
  mainNumber?: string;
}

export interface TicketQuery extends TicketFilters {
  /** Left out for the default, UPDATED */
  sort?: Sort;
  /** By the day for which they are needed, instead of a list */
  agenda?: boolean;
  /** Starts at 1, unlike the API's */
  page: number;
}

const Q_LENGTH = 100;

const isOneOf = (values: readonly string[]) => (value: string) => values.includes(value);
const isTrue = (value: string) => value === "true";

const rules: Record<Exclude<keyof TicketQuery, "q">, (value: string) => boolean> = {
  status: isOneOf(statusValues),
  priority: isOneOf(priorityValues),
  category: isOneOf(categoryValues),
  serviceId: isUuid,
  entityId: isUuid,
  assignee: (value) => value === "me" || value === "none" || isUuid(value),
  mine: isTrue,
  overdue: isTrue,
  neededBeforeDue: isTrue,
  mainNumber: isTicketNumber,
  sort: isOneOf(sortValues),
  agenda: isTrue,
  page: (value) => /^[1-9]\d{0,5}$/.test(value),
};

/** Reads the address of a list of tickets. Null when it makes no sense. */
export function parseTicketQuery(params: Record<string, string | string[] | undefined>): TicketQuery | null {
  // An empty value is what a form sends for a field that was left alone
  const given = Object.keys(rules).filter((name) => params[name] !== undefined && params[name] !== "");
  const isValid = given.every((name) => {
    const value = params[name];
    return typeof value === "string" && rules[name as keyof typeof rules](value);
  });
  if (!isValid || Array.isArray(params.q)) return null;
  const { mine, overdue, neededBeforeDue, agenda, sort, page, ...values } = Object.fromEntries(given.map((name) => [name, params[name] as string]));
  return {
    // Cut like the search box does, rather than an error for a long text
    q: params.q?.trim().slice(0, Q_LENGTH) || undefined,
    ...values,
    mine: mine ? true : undefined,
    overdue: overdue ? true : undefined,
    neededBeforeDue: neededBeforeDue ? true : undefined,
    agenda: agenda ? true : undefined,
    sort: sort === "UPDATED" ? undefined : (sort as Sort | undefined),
    page: page ? Number(page) : 1,
  };
}

/** Without the filters that the API ignores for this user, so that the page does not claim them. */
export function forRequester(query: TicketQuery, isRequester: boolean): TicketQuery {
  return isRequester ? { ...query, entityId: undefined, assignee: undefined, mainNumber: undefined } : { ...query, mine: undefined };
}

function search(values: Record<string, string | number | boolean | undefined>): string {
  const params = Object.entries(values).flatMap(([name, value]) => (value ? [[name, String(value)]] : []));
  return params.length > 0 ? `?${new URLSearchParams(params)}` : "";
}

/** Six weeks */
export const AGENDA_DAYS = 42;

const forApi = ({ agenda, ...query }: Partial<TicketQuery>) => (agenda ? { ...query, neededWithin: AGENDA_DAYS, sort: "NEEDED" } : query);

export function ticketsApiPath({ page = 1, ...query }: Partial<TicketQuery>): string {
  return `/api/tickets${search({ ...forApi(query), page: page - 1 })}`;
}

export function exportApiPath(query: TicketQuery): string {
  return `/api/tickets/export${search({ ...forApi(query), mine: undefined, page: undefined })}`;
}

export function ticketsHref({ page = 1, ...query }: Partial<TicketQuery>, path = "/tickets"): string {
  return `${path}${search({ ...query, page: page > 1 ? page : undefined })}`;
}

// ---- From a list to its tickets, one after the other, and back ----

const ROWS = 20;

/**
 * The address of a ticket that remembers its list: which one, and the tickets below this one. Their numbers and not a
 * position, because work on a ticket moves it in the list or out of it.
 */
export function ticketHref(number: number, list: Partial<TicketQuery>, rest: number[]): string {
  return `/tickets/${number}${search({ list: ticketsHref(list, "").slice(1), then: rest.join("-") })}`;
}

/** Reads that address again. What makes no sense counts as absent: the ticket itself can still be shown. */
export function openedFrom(params: Record<string, string | string[] | undefined>): { list: TicketQuery; rest: number[] } {
  const { list, then } = params;
  const query = typeof list === "string" && parseTicketQuery(Object.fromEntries(new URLSearchParams(list)));
  const rest = typeof then === "string" ? then.split("-") : [];
  return { list: query || { page: 1 }, rest: rest.length < ROWS && rest.every(isTicketNumber) ? rest.map(Number) : [] };
}

// ---- Quick views: sets of filters with a name ----

const staffViews = {
  all: {},
  assignedToMe: { assignee: "me" },
  unassigned: { assignee: "none" },
  overdue: { overdue: true },
} satisfies Record<string, TicketFilters>;

const requesterViews = {
  entity: {},
  mine: { mine: true },
  waitingForMe: { mine: true, status: "WAITING" },
} satisfies Record<string, TicketFilters>;

export type View = keyof typeof staffViews | keyof typeof requesterViews;

const viewsFor = (isRequester: boolean) => Object.entries(isRequester ? requesterViews : staffViews) as [View, TicketFilters][];

/** The views with the query of each. A view replaces what the other views set, and keeps the rest. */
export function ticketViews(query: TicketQuery, isRequester: boolean) {
  const views = viewsFor(isRequester);
  const cleared = Object.fromEntries(views.flatMap(([, filters]) => Object.keys(filters)).map((name) => [name, undefined]));
  const current = currentView(query, isRequester);
  return views.map(([view, filters]) => ({
    view,
    query: { ...query, ...cleared, ...filters, page: 1 },
    current: view === current,
  }));
}

/** The most specific view that the query matches. */
function currentView(query: TicketQuery, isRequester: boolean): View {
  const size = (filters: TicketFilters) => Object.keys(filters).length;
  const matching = viewsFor(isRequester).filter(([, filters]) =>
    Object.entries(filters).every(([name, value]) => query[name as keyof TicketFilters] === value),
  );
  return matching.toSorted(([, a], [, b]) => size(b) - size(a))[0]![0];
}

const filterNames = ["q", "status", "priority", "category", "serviceId", "entityId", "assignee", "mine", "overdue", "neededBeforeDue", "mainNumber"] as const;

/** The filters on top of the current view: each one can be taken away. */
export function extraFilters(query: TicketQuery, isRequester: boolean): (keyof TicketFilters)[] {
  const view = currentView(query, isRequester);
  const ofView = Object.keys(Object.fromEntries(viewsFor(isRequester))[view]!);
  return filterNames.filter((name) => query[name] !== undefined && !ofView.includes(name));
}
