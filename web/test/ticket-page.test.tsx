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
  getRole: async () => (page.me as User).role,
  getTicket: async () => ({ ok: true, data: page.ticket }),
}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next/navigation", async (original) => ({ ...(await original<object>()), useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async () => createTranslator({ locale: "en", messages }),
}));
// The real fields and buttons, in a form that remembers its action
vi.mock("@/components/form", async (original) => ({
  ...(await original<object>()),
  ActionForm: ({ action, active = true, className, children }: { action: FormAction; active?: boolean; className?: string; children: React.ReactNode }) =>
    active && (
      <form data-form={forms.push(action) - 1} className={className}>
        {children}
      </form>
    ),
}));

afterEach(() => {
  vi.resetAllMocks();
  forms.length = 0;
});

const agent: User = { id: "a", name: "Agent A", email: null, role: "AGENT", entity: null };

const file = (id: string, internal: boolean): TicketDetail["attachments"][number] => ({
  id,
  fileName: `${id}.pdf`,
  contentType: "application/pdf",
  size: 1,
  author: { id: "a", name: "Agent A" },
  internal,
  createdAt: "2026-08-22T10:00:00Z",
});

async function renderPage(me: User, status: Status, allowedStatuses: Status[], change: Partial<TicketDetail> = {}, searchParams = {}) {
  const at = "2026-08-22T10:00:00Z";
  const entity = { id: "e", nameFr: "Établissement A", nameAr: "المؤسسة أ", nameEn: "Institution A" };
  page.me = me;
  page.ticket = {
    number: 7,
    version: 0,
    entity,
    service: null,
    category: "OTHER",
    priority: "LOW",
    status,
    subject: "s",
    description: "d",
    requester: { id: "r", name: "Demandeur A" },
    assignee: null,
    createdAt: at,
    updatedAt: at,
    dueAt: at,
    neededOn: null,
    neededBeforeDue: false,
    overdue: false,
    resolvedAt: null,
    allowedStatuses,
    messages: [],
    history: [],
    attachments: [],
    rating: null,
    widerProblem: false, journey: status === "NEW" ? [{ status, at }] : [{ status: "NEW", at }, { status, at }],
    mainTicket: null,
    linkedTickets: [],
    servicePoints: [],
    closesOn: null,
    ...change,
  } satisfies TicketDetail;
  api.mockResolvedValue({ ok: true, data: [] });
  const props = { params: Promise.resolve({ locale: "en", number: "7" }), searchParams: Promise.resolve(searchParams) };
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      {await TicketPage(props)}
    </NextIntlClientProvider>,
  );
  api.mockClear();
  return html;
}

async function render(...args: Parameters<typeof renderPage>) {
  const html = await renderPage(...args);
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
    api.mockResolvedValue({ ok: true, data: { messages: [] } });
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

  expect(reply!.sent).toEqual(["/api/tickets/7/messages", { method: "POST", body: { requestId: null, body: "x", internal: false } }]);
  for (const words of replyWords) expect(reply!.html).toContain(words);
  for (const words of noteWords) expect(reply!.html).not.toContain(words);
  expect(reply!.html).not.toContain("internal-note");

  expect(note!.sent).toEqual(["/api/tickets/7/messages", { method: "POST", body: { requestId: null, body: "x", internal: true } }]);
  for (const words of noteWords) expect(note!.html).toContain(words);
  for (const words of replyWords) expect(note!.html).not.toContain(words);
  expect(note!.html).toContain("internal-note");
});

test("a requester gets the reply form only", async () => {
  const written = await messageForms({ ...agent, role: "REQUESTER" });
  expect(written.map(({ sent }) => sent![1]!.body)).toEqual([{ requestId: null, body: "x", internal: false }]);
});

test("a reply can wait for the answer or resolve, in one step, where that makes sense", async () => {
  const moves = async (me: User, status: Status) => {
    const reply = (await render(me, status, [])).find(({ html }) => html.includes('name="body"'))!;
    return [...reply.html.matchAll(/value="([A-Z]*)"[^>]* name="status"/g)].map((match) => match[1]);
  };
  for (const status of ["NEW", "IN_PROGRESS"] as const) expect(await moves(agent, status)).toEqual(["", "WAITING", "RESOLVED"]);
  expect(await moves(agent, "WAITING")).toEqual(["", "RESOLVED"]);
  expect(await moves(agent, "RESOLVED")).toEqual([""]);
  expect(await moves({ ...agent, role: "REQUESTER" }, "IN_PROGRESS")).toEqual([""]);
});

test("the way back leads to the list the ticket was opened from, and the next one is the next of that list", async () => {
  const from = { list: "status=NEW&sort=DUE&page=2", then: "9-4" };
  const html = await renderPage(agent, "NEW", [], {}, from);
  expect(html).toContain('href="/en/tickets?status=NEW&amp;sort=DUE&amp;page=2"');
  expect(html.split('href="/en/tickets/9?list=status%3DNEW%26sort%3DDUE%26page%3D2&amp;then=4"')).toHaveLength(3);
  expect(html).toContain("Next ticket (2 more)");

  const last = await renderPage(agent, "NEW", [], {}, { list: from.list });
  expect(last).toContain(messages.ticket.backToList);
  expect(last).not.toContain("Next ticket");
  // A requester has a way back, but no pile of work
  const theirs = await renderPage({ ...agent, role: "REQUESTER" }, "NEW", [], {}, from);
  expect(theirs).toContain('href="/en/tickets?status=NEW&amp;sort=DUE&amp;page=2"');
  expect(theirs).not.toContain("Next ticket");
});

test("a ticket that an agent typed for a caller says so, to everybody", async () => {
  const created = { id: 1, type: "CREATED" as const, from: null, to: "NEW", at: "2026-08-22T10:00:00Z" };
  for (const me of [agent, { ...agent, id: "r", role: "REQUESTER" as const }]) {
    expect(await renderPage(me, "NEW", [], { history: [{ ...created, actor: { id: "z", name: "Agent Z" } }] })).toMatch(/Ticket typed by .?Agent Z/);
    expect(await renderPage(me, "NEW", [], { history: [{ ...created, actor: { id: "r", name: "Demandeur A" } }] })).not.toContain("typed by");
  }
});

const point = { textFr: "La salle", textAr: "القاعة", textEn: "The room" };

test("an agent asks for the points of the service, and the ticket waits", async () => {
  const [ask] = (await render(agent, "NEW", [], { servicePoints: [point], version: 3 })).filter(({ html }) => html.includes('name="point La salle"'));
  expect(ask!.html).toContain("The room");
  const data = new FormData();
  expect(await ask!.action(emptyForm, data)).toMatchObject({ errors: { points: { text: "none" } } });
  expect(api).not.toHaveBeenCalled();
  data.set("point La salle", "on");
  data.set("requestId", "one");
  data.set("version", "3");
  api.mockResolvedValue({ ok: false, failure: "unavailable" });
  expect((await ask!.action(emptyForm, data)).values).toMatchObject({ "point La salle": "on", requestId: "one" });
  api.mockResolvedValue({ ok: true, data: { status: "WAITING", messages: [{ body: "", internal: false, points: [point] }] } });
  expect(await ask!.action(emptyForm, data)).toMatchObject({ done: true });
  expect(api.mock.lastCall).toEqual(["/api/tickets/7/messages", { method: "POST", body: { requestId: "one", body: "", internal: false, points: ["La salle"], status: "WAITING", version: 3 } }]);
  for (const status of ["RESOLVED", "CLOSED"] as const) expect(await renderPage(agent, status, [], { servicePoints: [point] })).not.toContain('name="point La salle"');
});

test("an automatic closing is announced with its last day", async () => {
  const html = await renderPage({ ...agent, id: "r", role: "REQUESTER" }, "RESOLVED", [], { closesOn: "2027-01-05" });
  expect(html).toContain("Closes automatically after Tuesday, 5 January 2027");
  expect(html).toContain(messages.followUp.closingText);
});

test("a question is read in the language of the page", async () => {
  const at = "2026-08-22T10:00:00Z";
  const html = await renderPage({ ...agent, id: "r", role: "REQUESTER" }, "WAITING", [], { messages: [{ id: 1, author: { id: "a", name: "Agent A" }, fromStaff: true, body: "", points: [point], internal: false, createdAt: at }] });
  expect(html).toContain(messages.ask.asked);
  // Also in the notice above everything else
  for (const part of html.split(messages.ticket.answer)) expect(part).toContain("The room");
  expect(html).not.toContain("La salle");
});

test("closing for good is folded away, with a warning", async () => {
  const [move] = await render(agent, "RESOLVED", ["CLOSED", "IN_PROGRESS"]);
  const [, folded] = move!.html.split("<details");
  expect(move!.html.match(/value="CLOSED"/g)).toHaveLength(1);
  expect(folded).toContain('value="CLOSED"');
  expect(folded).toContain(messages.ticket.closeWarning);
});

test("whoever meets a closed ticket learns what they can do", async () => {
  expect(await renderPage(agent, "CLOSED", [])).toContain(messages.ticket.closed);
  expect(await renderPage({ ...agent, id: "r", role: "REQUESTER" }, "CLOSED", [])).toContain(messages.ticket.closedForRequester);
});

test("a ticket that waits for its requester begins with the question", async () => {
  const say = (id: number, body: string, internal = false, fromStaff = true) => ({ id, author: { id: "a", name: "Agent A" }, fromStaff, body, points: [], internal, createdAt: "2026-08-22T10:00:00Z" });
  const change = { messages: [say(1, "First"), say(2, "Which room?"), say(3, "Mine", false, false)] };
  const requester: User = { ...agent, id: "r", role: "REQUESTER" };
  const [beforeAnswer] = (await renderPage(requester, "WAITING", [], change)).split(messages.ticket.answer);
  expect(beforeAnswer).toContain("Which room?");
  expect(beforeAnswer).not.toContain("First");
  for (const html of [await renderPage(requester, "IN_PROGRESS", [], change), await renderPage(agent, "WAITING", [], change), await renderPage({ ...requester, id: "colleague" }, "WAITING", [], change)]) {
    expect(html).not.toContain(messages.ticket.answer);
  }
});

test("every form that changes the state of the ticket sends the version it shows", async () => {
  const forms = await render(agent, "RESOLVED", ["CLOSED"], { version: 12 });
  const changing = forms.filter(({ html }) => /name="(status|assigneeId|priority)"/.test(html));
  // The move, who has it, the priority, and the reply that may come with a move
  expect(changing).toHaveLength(4);
  for (const { html } of changing) expect(html).toContain('<input type="hidden" name="version" value="12"/>');
});

test("internal files are only ever added in the plum section, and requesters have none", async () => {
  const uploads = (html: string) => [...html.matchAll(/<form (?=[^>]*method="post")[^>]*action="\/api\/tickets\/7\/attachments"[\s\S]*?<\/form>/g)].map(([form]) => form);
  const html = await renderPage(agent, "IN_PROGRESS", [], { attachments: [file("open", false), file("secret", true)] });
  const [shared, internal] = html.split('<section class="internal-note">');
  expect(uploads(shared!)).toHaveLength(1);
  expect(shared).not.toContain('name="internal"');
  expect(uploads(shared!)[0]).not.toContain(messages.files.chooseInternal);
  expect(uploads(internal!)).toHaveLength(1);
  expect(uploads(internal!)[0]).toContain('<input type="hidden" name="internal" value="true"/>');
  expect(uploads(internal!)[0]).toContain(messages.files.chooseInternal);
  expect(internal).toContain("secret.pdf");
  expect(internal).not.toContain("open.pdf");

  const forRequester = await renderPage({ ...agent, id: "r", role: "REQUESTER" }, "IN_PROGRESS", []);
  expect(uploads(forRequester)).toHaveLength(1);
  expect(forRequester).not.toContain("internal-note");
});

test("a file can be deleted by its author or an administrator, while the ticket is open", async () => {
  const attachments = [file("open", false)];
  const canDelete = async (me: User, status: Status) => (await renderPage(me, status, [], { attachments })).includes(messages.files.deleteConfirm);
  expect(await canDelete(agent, "IN_PROGRESS")).toBe(true);
  expect(await canDelete({ ...agent, id: "b" }, "IN_PROGRESS")).toBe(false);
  expect(await canDelete({ ...agent, id: "b", role: "ADMIN" }, "IN_PROGRESS")).toBe(true);
  expect(await canDelete(agent, "CLOSED")).toBe(false);
});

test("the person who opened the ticket rates it once it is resolved, others only read the rating", async () => {
  const canRate = async (id: string, status: Status) =>
    (await render({ ...agent, id, role: "REQUESTER" }, status, [])).some(({ html }) => html.includes('name="score"'));
  expect(await canRate("r", "RESOLVED")).toBe(true);
  expect(await canRate("r", "CLOSED")).toBe(true);
  expect(await canRate("colleague", "RESOLVED")).toBe(false);
  const rating = { score: 2, comment: "slow", at: "2026-08-22T10:00:00Z" };
  const html = await renderPage(agent, "RESOLVED", [], { rating });
  expect(html).toContain(messages.rating.scores[2]);
  expect(html).toContain("slow");
  expect(html).not.toContain('name="score"');
});

test("the service is on the ticket, also one that is no longer offered", async () => {
  const service = { id: "s", nameFr: "f", nameAr: "a", nameEn: "Old service", icon: "OTHER" as const };
  const html = await renderPage(agent, "CLOSED", [], { service });
  expect(html).toContain("Old service");
});

const linked = (number: number, subject: string): TicketDetail["linkedTickets"][number] => ({
  number,
  subject,
  status: "NEW",
  entity: { id: "e2", nameFr: "Autre", nameAr: "أخرى", nameEn: "Other entity" },
});

test("the unit sees the linked tickets and can take one off, a requester only learns of a wider problem", async () => {
  const change = { widerProblem: true, linkedTickets: [linked(41, "Printer A"), linked(42, "Printer B")] };
  const html = await renderPage(agent, "IN_PROGRESS", [], change);
  for (const text of ["Printer A", "Printer B", "2 linked tickets", "mainNumber=7", "Unlink ticket no. 42", 'name="numbers"']) expect(html).toContain(text);
  expect(html).not.toContain(messages.linked.widerTitle);

  // Whatever the API says by mistake
  const theirs = await renderPage({ ...agent, id: "r", role: "REQUESTER" }, "IN_PROGRESS", [], { ...change, mainTicket: linked(40, "Main one") });
  expect(theirs).toContain(messages.linked.widerTitle);
  for (const text of ["Printer", "Main one", "Other entity", "mainNumber", "Unlink", 'name="numbers"', "linked ticket"]) expect(theirs).not.toContain(text);
});

test("resolving a main ticket says what else it resolves", async () => {
  const linkedTickets = [linked(41, "A"), linked(42, "B"), { ...linked(43, "C"), status: "RESOLVED" as const }];
  expect(await renderPage(agent, "IN_PROGRESS", ["RESOLVED"], { linkedTickets })).toContain("Resolving it also resolves 2 linked tickets.");
  expect(await renderPage(agent, "RESOLVED", ["CLOSED"], { linkedTickets })).not.toContain("also resolves");
});

test("a linked ticket shows its main ticket and takes no others", async () => {
  const html = await renderPage(agent, "NEW", [], { widerProblem: true, mainTicket: linked(40, "Main one") });
  expect(html).toContain("Main one");
  expect(html).toContain("Unlink ticket no. 7");
  expect(html).not.toContain('name="numbers"');
  expect(await renderPage(agent, "CLOSED", [], { widerProblem: true, mainTicket: linked(40, "Main one") })).not.toContain("Unlink");
});

test("an answer can become a help article once the ticket is resolved, and only the unit is asked", async () => {
  const messages: TicketDetail["messages"] = [{ id: 1, author: { id: "a", name: "Agent A" }, fromStaff: true, body: "Restart it", points: [], internal: false, createdAt: "2026-08-22T10:00:00Z" }];
  const link = 'href="/en/tickets/7/article"';
  expect(await renderPage(agent, "RESOLVED", [], { messages })).toContain(link);
  expect(await renderPage(agent, "IN_PROGRESS", [], { messages })).not.toContain(link);
  expect(await renderPage(agent, "RESOLVED", [], { messages: [{ ...messages[0]!, internal: true }] })).not.toContain(link);
  expect(await renderPage({ ...agent, id: "r", role: "REQUESTER" }, "RESOLVED", [], { messages })).not.toContain(link);
});
