import type { AuditEntry } from "./api";

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i;
const TICKET = /(?<=^\/api\/tickets\/)\d+/;

// Each one has a sentence under `audit.sentences` in the message files
const routes = {
  "POST /api/entities": "entityAdded",
  "PUT /api/entities/{id}": "entityChanged",
  "DELETE /api/entities/{id}": "entityDeleted",
  "PUT /api/users/{id}/entity": "userAttached",
  "PUT /api/users/{id}/active": "accessChanged",
  "POST /api/templates": "templateAdded",
  "PUT /api/templates/{id}": "templateChanged",
  "DELETE /api/templates/{id}": "templateDeleted",
  "POST /api/announcements": "announcementAdded",
  "PUT /api/announcements/{id}": "announcementChanged",
  "DELETE /api/announcements/{id}": "announcementDeleted",
  "POST /api/articles": "articleAdded",
  "PUT /api/articles/{id}": "articleChanged",
  "DELETE /api/articles/{id}": "articleDeleted",
  "DELETE /api/article-proposals/{id}": "proposalRefused",
  "DELETE /api/missed-searches/{id}": "missedSettled",
  "POST /api/workload/moves": "ticketsMoved",
  "POST /api/services": "serviceAdded",
  "PUT /api/services/{id}": "serviceChanged",
  "PUT /api/calendar/schedule": "scheduleChanged",
  "PUT /api/calendar/periods": "periodsChanged",
  "PUT /api/calendar/days-off": "daysOffChanged",
  "PUT /api/settings/sla": "slaChanged",
  "PUT /api/settings/follow-up": "followUpChanged",
  "GET /api/tickets/export": "ticketsExported",
  "GET /api/tickets/{number}": "ticketRead",
  "GET /api/tickets/{number}/attachments/{id}": "fileRead",
} as const;

/** What an entry of the log says, and the id or the number of what it is about. Null for a route this version does not know. */
export function describeAudit({ method, path }: Pick<AuditEntry, "method" | "path">) {
  // The filters of an export follow a question mark
  const [resource = ""] = path.split("?");
  const id = UUID.exec(resource)?.[0];
  const number = TICKET.exec(resource)?.[0];
  const route = `${method} ${resource.replace(UUID, "{id}").replace(TICKET, "{number}")}`;
  return route in routes ? { sentence: routes[route as keyof typeof routes], id, number } : null;
}
