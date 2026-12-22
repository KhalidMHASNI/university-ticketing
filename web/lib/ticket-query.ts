import { statusValues } from "./api-schema";
import { isUuid } from "./form";
import type { Status } from "./api";

export interface TicketQuery {
  status?: Status;
  entityId?: string;
  /** Starts at 1, unlike the API's */
  page: number;
}

/** Reads the address of the ticket list. Null when it makes no sense. */
export function parseTicketQuery(params: Record<string, string | string[] | undefined>): TicketQuery | null {
  // The filter form sends an empty value for "all"
  const { status = "", entityId = "", page = "1" } = params;
  if (status !== "" && !statusValues.includes(status as Status)) return null;
  if (typeof entityId !== "string" || (entityId !== "" && !isUuid(entityId))) return null;
  if (typeof page !== "string" || !/^[1-9]\d{0,5}$/.test(page)) return null;
  return { status: (status as Status) || undefined, entityId: entityId || undefined, page: Number(page) };
}

function search(values: Record<string, string | number | undefined>): string {
  const params = Object.entries(values).flatMap(([name, value]) => (value ? [[name, String(value)]] : []));
  return params.length > 0 ? `?${new URLSearchParams(params)}` : "";
}

export function ticketsApiPath({ status, entityId, page }: TicketQuery): string {
  return `/api/tickets${search({ status, entityId, page: page - 1 })}`;
}

export function ticketsHref({ status, entityId, page }: TicketQuery): string {
  return `/tickets${search({ status, entityId, page: page > 1 ? page : undefined })}`;
}
