import type { HistoryEntry, Message, Person, Status, TicketDetail } from "./api";
import type { Attachment } from "./files";

export interface FileEvent {
  type: "FILE";
  id: string;
  actor: Person;
  at: string;
  /** Of the ticket */
  number: number;
  file: Attachment;
}

export type TicketEvent = HistoryEntry | FileEvent;

/** Messages, and between them the events that happened since the one before, oldest first. */
export function timeline(messages: Message[], events: TicketEvent[]): (Message | TicketEvent[])[] {
  const items: (Message | TicketEvent[])[] = [];
  // Messages first: a reply and the change of status that it causes have the same time
  const ordered = [...messages, ...events]
    .map((item) => ({ item, time: Date.parse("at" in item ? item.at : item.createdAt) }))
    .sort((a, b) => a.time - b.time);
  for (const { item } of ordered) {
    const last = items.at(-1);
    if (!("at" in item)) items.push(item);
    else if (Array.isArray(last)) last.push(item);
    else items.push([item]);
  }
  return items;
}

export type Side = "requester" | "unit";

/**
 * Who speaks for whom. The API does not say it of an author, so it is read from what only the unit can do.
 * Somebody who shows no sign, such as a colleague of the requester, stays without a label.
 */
export function sides(ticket: Pick<TicketDetail, "requester" | "assignee" | "messages" | "history">, unit: Person[]) {
  const ids = new Set(unit.map(({ id }) => id));
  if (ticket.assignee) ids.add(ticket.assignee.id);
  for (const { internal, author } of ticket.messages) if (internal) ids.add(author.id);
  for (const { type, from, to, actor } of ticket.history) {
    // A requester can only reopen, or set the work going again with a reply
    const byAnyone = type === "CREATED" || (type === "STATUS" && to === "IN_PROGRESS" && from !== "NEW");
    if (!byAnyone) ids.add(actor.id);
  }
  return ({ id }: Person): Side | undefined => (id === ticket.requester.id ? "requester" : ids.has(id) ? "unit" : undefined);
}

export interface Station {
  status: Status;
  state: "done" | "current" | "ahead";
  /** When the ticket last got there */
  at?: string;
}

/** The four stations of the line. A ticket that waits stands at the second one. */
export function journey({ status, createdAt, history }: Pick<TicketDetail, "status" | "createdAt" | "history">): Station[] {
  const stations: Status[] = ["NEW", status === "WAITING" ? "WAITING" : "IN_PROGRESS", "RESOLVED", "CLOSED"];
  const current = stations.indexOf(status);
  return stations.map((station, index) => ({
    status: station,
    state: index < current ? "done" : index === current ? "current" : "ahead",
    at:
      index > current
        ? undefined
        : station === "NEW"
          ? createdAt
          : history.findLast(({ type, to }) => type === "STATUS" && to === station)?.at,
  }));
}
