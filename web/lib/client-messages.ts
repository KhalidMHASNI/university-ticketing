import type { Messages } from "next-intl";

/** The texts of the components that run in the browser. test/client-messages.test.ts finds one that is missing here. */
export const everywhere = [
  "app", "ask", "board", "categories", "failures", "files", "form", "languages", "moves", "nav", "newTicket", "notifications", "palette",
  "priorities", "rating", "serviceChoice", "statuses", "suggestions", "ticket", "tickets", "ui", "workplace",
] as const satisfies (keyof Messages)[];

export const administration = ["admin", "announcements", "calendar", "services", "sla", "users"] as const satisfies (keyof Messages)[];

export function pick(messages: Messages, names: readonly (keyof Messages)[]): Partial<Messages> {
  return Object.fromEntries(names.map((name) => [name, messages[name]]));
}
