import type { TicketDetail } from "./api";

export type TicketState = ReturnType<typeof ticketState>;

/**
 * What tells an open page that it is out of date. Only from what the page shows its reader anyway: the version and the
 * date of the last change would tell a requester that something happened that they are not to know.
 */
export function ticketState({ messages, status, assignee, attachments }: TicketDetail) {
  return { messages: messages.length, rest: [status, assignee?.name, attachments.length].join(" ") };
}
