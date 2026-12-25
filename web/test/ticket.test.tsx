import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { HistoryList } from "@/components/history-list";
import { MessageList } from "@/components/message-list";
import messages from "@/messages/en.json";

const person = { id: "00000000-0000-4000-8000-000000000003", name: "Agent A" };
const at = "2026-08-22T10:00:00Z";

const render = (children: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      {children}
    </NextIntlClientProvider>,
  );

test("an internal note is told apart from a reply in words, not only by its look", () => {
  const list = (internal: boolean) =>
    render(<MessageList messages={[{ id: 1, author: person, fromStaff: internal, body: "<b>x</b>", points: [], internal, createdAt: at }]} />);
  expect(list(true)).toContain(messages.ticket.note);
  expect(list(true)).toContain("internal-note");
  expect(list(false)).not.toContain(messages.ticket.note);
  expect(list(false)).not.toContain("internal-note");
  expect(list(false)).toContain("&lt;b&gt;x&lt;/b&gt;");
});

test("history entries are sentences", () => {
  const entry = { actor: person, at };
  const html = render(
    <HistoryList
      history={[
        { ...entry, id: 1, type: "STATUS", from: "NEW", to: "IN_PROGRESS" },
        { ...entry, id: 2, type: "ASSIGNEE", from: null, to: "Agent B" },
        { ...entry, id: 3, type: "ASSIGNEE", from: "Agent B", to: null },
        { ...entry, id: 4, type: "PRIORITY", from: "LOW", to: "URGENT" },
        { ...entry, id: 5, type: "CLOSING", actor: null, from: null, to: "2027-01-05" },
        { ...entry, id: 6, type: "STATUS", actor: null, from: "RESOLVED", to: "CLOSED" },
      ]}
    />,
  ).replace(/[\u2068\u2069]/g, "");
  expect(html).toContain("Agent A changed the status from “New” to “In progress”.");
  expect(html).toContain("Agent A assigned the ticket to Agent B.");
  expect(html).toContain("Agent A unassigned Agent B.");
  expect(html).toContain("Agent A changed the priority from “Low” to “Urgent”.");
  expect(html).toContain("Automatic closing announced, after Tuesday, 5 January 2027.");
  expect(html).toContain("The status changed automatically from “Resolved” to “Closed”.");
});

test("the API says who writes for the unit, and a colleague of the requester gets no label", () => {
  const list = (fromStaff: boolean, requesterId: string) =>
    render(<MessageList requesterId={requesterId} messages={[{ id: 1, author: person, fromStaff, body: "x", points: [], internal: false, createdAt: at }]} />);
  expect(list(true, "other")).toContain(messages.workplace.unit);
  expect(list(false, person.id)).toContain(messages.tickets.requester);
  expect(list(false, "other")).not.toContain(messages.tickets.requester);
  expect(list(false, "other")).not.toContain(messages.workplace.unit);
});
