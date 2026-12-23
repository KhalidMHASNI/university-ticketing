import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { HistoryList } from "@/components/history-list";
import { MessageList } from "@/components/message-list";
import messages from "@/messages/en.json";

const person = { id: "00000000-0000-4000-8000-000000000003", name: "Imane" };
const at = "2026-08-22T10:00:00Z";

const render = (children: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      {children}
    </NextIntlClientProvider>,
  );

test("an internal note is told apart from a reply in words, not only by its look", () => {
  const list = (internal: boolean) =>
    render(<MessageList messages={[{ id: 1, author: person, body: "<b>x</b>", internal, createdAt: at }]} />);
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
        { ...entry, id: 2, type: "ASSIGNEE", from: null, to: "Karim" },
        { ...entry, id: 3, type: "ASSIGNEE", from: "Karim", to: null },
        { ...entry, id: 4, type: "PRIORITY", from: "LOW", to: "URGENT" },
      ]}
    />,
  ).replace(/[\u2068\u2069]/g, "");
  expect(html).toContain("Imane changed the status from “New” to “In progress”.");
  expect(html).toContain("Imane assigned the ticket to Karim.");
  expect(html).toContain("Imane unassigned Karim.");
  expect(html).toContain("Imane changed the priority from “Low” to “Urgent”.");
});
