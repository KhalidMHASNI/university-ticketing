import type { TicketDetail } from "./api";

const LINES = 6;
const LENGTH = 600;

/**
 * What goes on paper, field by field. Nobody knows who will read the sheet, so it takes nothing from the messages, the files
 * and the history, whoever prints it: they hold internal notes and internal files. The agent stays out as well.
 */
export function receiptOf(ticket: TicketDetail) {
  const { number, entity, requester, service, category, priority, status, createdAt, neededOn, dueAt, resolvedAt, subject, description } = ticket;
  return { number, entity, requester, service, category, priority, status, createdAt, neededOn, dueAt, resolvedAt, subject, description: beginning(description) };
}

/** As much as leaves the sheet at one page. */
function beginning(text: string): string {
  // By characters, not by halves of an emoji
  const start = [...text.split("\n").slice(0, LINES).join("\n")].slice(0, LENGTH).join("");
  return start === text ? text : `${start.trimEnd()}…`;
}
