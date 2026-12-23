import { createTranslator, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import TicketPage from "@/app/[locale]/(app)/tickets/[number]/page";
import type { Status, TicketDetail, User, Write } from "@/lib/api";
import { emptyForm, type FormAction } from "@/lib/form";
import messages from "@/messages/en.json";

const { api, page, forms } = vi.hoisted(() => ({
  api: vi.fn<(path: string, init?: Write) => Promise<unknown>>(),
  page: {} as { me: unknown; ticket: unknown },
  forms: [] as FormAction[],
}));

vi.mock("@/lib/api", () => ({
  api,
  getMe: async () => ({ ok: true, data: page.me }),
  getTicket: async () => ({ ok: true, data: page.ticket }),
}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async () => createTranslator({ locale: "en", messages }),
}));
// The real fields and buttons, in a form that remembers its action
vi.mock("@/components/form", async (original) => ({
  ...(await original<object>()),
  ActionForm: ({ action, className, children }: { action: FormAction; className?: string; children: React.ReactNode }) => (
    <form data-form={forms.push(action) - 1} className={className}>
      {children}
    </form>
  ),
}));

afterEach(() => {
  vi.resetAllMocks();
  forms.length = 0;
});

const agent: User = { id: "a", name: "Imane", email: null, role: "AGENT", entity: null };

async function render(me: User, status: Status, allowedStatuses: Status[]) {
  const at = "2026-08-22T10:00:00Z";
  const entity = { id: "e", nameFr: "Droit", nameAr: "الحقوق", nameEn: "Law" };
  page.me = me;
  page.ticket = {
    number: 7,
    version: 0,
    entity,
    category: "OTHER",
    priority: "LOW",
    status,
    subject: "s",
    description: "d",
    requester: { id: "r", name: "Salma" },
    assignee: null,
    createdAt: at,
    updatedAt: at,
    dueAt: at,
    overdue: false,
    resolvedAt: null,
    allowedStatuses,
    messages: [],
    history: [],
    attachments: [],
    rating: null,
  } satisfies TicketDetail;
  api.mockResolvedValue({ ok: true, data: [] });
  const props = { params: Promise.resolve({ locale: "en", number: "7" }), searchParams: Promise.resolve({}) };
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      {await TicketPage(props)}
    </NextIntlClientProvider>,
  );
  api.mockClear();
  return [...html.matchAll(/<form data-form="(\d+)"[\s\S]*?<\/form>/g)].map((match) => ({
    html: match[0],
    action: forms[Number(match[1])]!,
  }));
}

/** What each form that writes a message really sends, next to what it tells the user. */
async function messageForms(me: User) {
  const written = (await render(me, "IN_PROGRESS", [])).filter(({ html }) => html.includes('name="body"'));
  const results = [];
  for (const { html, action } of written) {
    const data = new FormData();
    data.set("body", "x");
    await action(emptyForm, data);
    results.push({ html, sent: api.mock.lastCall });
  }
  return results;
}

const noteWords = [messages.ticket.addNote, messages.ticket.noteHint, `>${messages.ticket.noteText}</label>`, `>${messages.ticket.saveNote}</button>`];
const replyWords = [messages.ticket.replyHintAgent, `>${messages.ticket.replyText}</label>`, `>${messages.ticket.sendToRequester}</button>`];

test("what an agent is told about a message is what happens to it", async () => {
  const [reply, note, ...others] = await messageForms(agent);
  expect(others).toEqual([]);

  expect(reply!.sent).toEqual(["/api/tickets/7/messages", { method: "POST", body: { body: "x", internal: false } }]);
  for (const words of replyWords) expect(reply!.html).toContain(words);
  for (const words of noteWords) expect(reply!.html).not.toContain(words);
  expect(reply!.html).not.toContain("internal-note");

  expect(note!.sent).toEqual(["/api/tickets/7/messages", { method: "POST", body: { body: "x", internal: true } }]);
  for (const words of noteWords) expect(note!.html).toContain(words);
  for (const words of replyWords) expect(note!.html).not.toContain(words);
  expect(note!.html).toContain("internal-note");
});

test("a requester gets the reply form only", async () => {
  const written = await messageForms({ ...agent, role: "REQUESTER" });
  expect(written.map(({ sent }) => sent![1]!.body)).toEqual([{ body: "x", internal: false }]);
});

test("closing for good is folded away, with a warning", async () => {
  const [move] = await render(agent, "RESOLVED", ["CLOSED", "IN_PROGRESS"]);
  const [, folded] = move!.html.split("<details");
  expect(move!.html.match(/value="CLOSED"/g)).toHaveLength(1);
  expect(folded).toContain('value="CLOSED"');
  expect(folded).toContain(messages.ticket.closeWarning);
});
