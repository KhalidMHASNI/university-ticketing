import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { saveEntity, setUserEntity } from "@/app/[locale]/(app)/admin/actions";
import { addNote, assignTicket, classifyTicket, createTicket, deleteFile, linkTickets, moveTicket, openTicket, rateTicket, sendReply, unlinkTicket } from "@/app/[locale]/(app)/tickets/actions";
import type { Write } from "@/lib/api";
import { emptyForm, isUuid } from "@/lib/form";

const { api, refresh } = vi.hoisted(() => ({
  api: vi.fn<(path: string, init: Write) => Promise<unknown>>(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "ar", getTranslations: async () => (key: string) => key }));

const id = "10000000-0000-4000-8000-000000000001";

beforeEach(() => api.mockResolvedValue({ ok: true, data: { number: 7, subject: "s", description: "d" } }));
const written = (status: string, body: string, internal = false) => ({ ok: true, data: { status, messages: [{ body, internal }] } });
afterEach(() => vi.resetAllMocks());

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const sent = () => api.mock.calls.map(([path, init]) => [init.method, path, init.body]);

test("a reply goes to the requester, a note does not", async () => {
  api.mockResolvedValue(written("NEW", "hello"));
  await sendReply(7, emptyForm, form({ body: "hello", internal: "true" }));
  await addNote(7, emptyForm, form({ body: "secret", internal: "false" }));
  expect(sent()).toEqual([
    ["POST", "/api/tickets/7/messages", { requestId: null, body: "hello", internal: false }],
    ["POST", "/api/tickets/7/messages", { requestId: null, body: "secret", internal: true }],
  ]);
});

test("a reply takes along the move that its button stands for, with the version that was on the page", async () => {
  api.mockResolvedValue(written("RESOLVED", "x"));
  await sendReply(7, emptyForm, form({ body: "x", status: "RESOLVED", version: "3" }));
  await sendReply(7, emptyForm, form({ body: "x", status: "", version: "3" }));
  expect(sent().map(([, , body]) => body)).toEqual([{ requestId: null, body: "x", internal: false, status: "RESOLVED", version: 3 }, { requestId: null, body: "x", internal: false }]);
  api.mockClear();
  expect(await sendReply(7, emptyForm, form({ body: "x", status: "CLOSED" }))).toMatchObject({ failure: "invalid" });
  await addNote(7, emptyForm, form({ body: "x", status: "RESOLVED" }));
  expect(sent().map(([, , body]) => body)).toEqual([{ requestId: null, body: "x", internal: true }]);
});

test("a reply that had got through already says so when its text or its button was changed since", async () => {
  api.mockResolvedValueOnce({ ok: false, failure: "unavailable" });
  expect(await sendReply(7, emptyForm, form({ requestId: id, body: "x" }))).toMatchObject({ message: "sendAgain", values: { requestId: id, body: "x" } });
  expect(sent()).toMatchObject([["POST", "/api/tickets/7/messages", { requestId: id }]]);

  api.mockResolvedValue(written("IN_PROGRESS", "x"));
  const changed = await sendReply(7, emptyForm, form({ requestId: id, body: "x and more" }));
  expect(changed).toMatchObject({ failure: "conflict", message: "alreadySent", values: { body: "x and more" } });
  expect(isUuid(changed.values.requestId!) && changed.values.requestId !== id).toBe(true);
  // The text is there, so it must not be sent again; the ticket did not move
  expect(await sendReply(7, emptyForm, form({ requestId: id, body: "x", status: "RESOLVED" }))).toMatchObject({ message: "alreadySentOnly", values: { body: "" } });
});

test("a success refreshes the page, a conflict too but keeps the text", async () => {
  api.mockResolvedValue(written("NEW", "x"));
  expect(await sendReply(7, emptyForm, form({ body: "x" }))).toMatchObject({ attempt: 1, done: true, values: {} });
  expect(refresh).toHaveBeenCalledTimes(1);
  api.mockResolvedValue({ ok: false, failure: "conflict" });
  expect(await sendReply(7, emptyForm, form({ body: "x" }))).toMatchObject({ failure: "conflict", values: { body: "x" } });
  expect(refresh).toHaveBeenCalledTimes(2);
});

test("other problems keep the text and leave the page alone", async () => {
  const fields = { category: "OTHER", priority: "LOW", subject: "s", description: "d" };
  for (const failure of ["invalid", "unauthorized", "forbidden", "notFound", "busy", "unavailable"]) {
    api.mockResolvedValue({ ok: false, failure });
    expect(await createTicket(emptyForm, form(fields))).toMatchObject({ failure, values: fields });
    expect(await addNote(7, emptyForm, form({ body: "x" }))).toMatchObject({ failure, values: { body: "x" } });
  }
  expect(refresh).not.toHaveBeenCalled();
});

test("a new ticket opens its page in the same language", async () => {
  const fields = { category: "OTHER", priority: "LOW", subject: "s", description: "d" };
  await expect(createTicket(emptyForm, form(fields))).rejects.toMatchObject({
    digest: expect.stringContaining(";/ar/tickets/7;"),
  });
  expect(sent()).toEqual([["POST", "/api/tickets", { ...fields, requestId: null, serviceId: null, neededOn: null }]]);
});

test("every attempt at a new ticket carries the same id, until its text was changed after it got through", async () => {
  const fields = { requestId: id, category: "OTHER", priority: "LOW", subject: "s", description: "d" };
  api.mockResolvedValueOnce({ ok: false, failure: "unavailable" });
  expect(await openTicket(emptyForm, form(fields))).toMatchObject({ message: "sendAgain", values: { requestId: id } });
  expect(sent()).toMatchObject([["POST", "/api/tickets", { requestId: id }]]);

  const changed = await openTicket(emptyForm, form({ ...fields, description: "d and more" }));
  expect(changed).toMatchObject({ failure: "conflict", message: "alreadyOpened", values: { description: "d and more" } });
  expect(changed.created).toBeUndefined();
  expect(isUuid(changed.values.requestId!)).toBe(true);
  expect(changed.values.requestId).not.toBe(id);
  expect(await openTicket(emptyForm, form({ ...fields, neededOn: "2027-02-01" }))).toMatchObject({ message: "alreadyOpened", values: { neededOn: "2027-02-01" } });
});

test("a ticket for a caller goes to that person, and only to a real id", async () => {
  api.mockResolvedValue({ ok: false, failure: "forbidden" });
  const fields = { category: "OTHER", priority: "LOW", subject: "s", description: "d" };
  await openTicket(emptyForm, form({ ...fields, requesterId: id }));
  expect(sent()).toEqual([["POST", `/api/requesters/${id}/tickets`, { ...fields, requestId: null, serviceId: null, neededOn: null }]]);
  for (const requesterId of ["", "../users"]) expect(await openTicket(emptyForm, form({ ...fields, requesterId }))).toMatchObject({ failure: "invalid" });
  expect(api).toHaveBeenCalledTimes(1);
});

test("a service that was withdrawn in the meantime is said at its field, and nothing typed is lost", async () => {
  const fields = { serviceId: id, category: "OTHER", priority: "LOW", subject: "s", description: "d" };
  api.mockResolvedValue({ ok: false, failure: "invalid" });
  expect(await openTicket(emptyForm, form(fields))).toMatchObject({ errors: { serviceId: { text: "goneText" } }, values: fields });
  expect(sent()).toEqual([["POST", "/api/tickets", { ...fields, requestId: null, neededOn: null }]]);
  expect((await openTicket(emptyForm, form({ ...fields, serviceId: "" }))).errors).toEqual({});
});

test("nobody is chosen by an empty value, never by a missing one", async () => {
  await assignTicket(7, emptyForm, form({ assigneeId: "" }));
  await assignTicket(7, emptyForm, form({ assigneeId: "", take: id }));
  await setUserEntity(id, emptyForm, form({ entityId: "" }));
  expect(sent()).toEqual([
    ["PUT", "/api/tickets/7/assignee", { assigneeId: null }],
    ["PUT", "/api/tickets/7/assignee", { assigneeId: id }],
    ["PUT", `/api/users/${id}/entity`, { entityId: null }],
  ]);
  expect(await assignTicket(7, emptyForm, form({}))).toMatchObject({ failure: "invalid" });
  expect(await setUserEntity(id, emptyForm, form({}))).toMatchObject({ failure: "invalid" });
  expect(api).toHaveBeenCalledTimes(3);
});

test("a ticket with files to come is opened without leaving the page", async () => {
  const fields = { category: "OTHER", priority: "LOW", subject: "s", description: "d" };
  expect(await openTicket(emptyForm, form(fields))).toMatchObject({ created: 7 });
  api.mockResolvedValue({ ok: false, failure: "unavailable" });
  const failed = await openTicket(emptyForm, form(fields));
  expect(failed).toMatchObject({ failure: "unavailable", values: fields });
  expect(failed.created).toBeUndefined();
});

test("a change says which state it was decided on, and a conflict keeps the choice", async () => {
  await moveTicket(7, emptyForm, form({ status: "RESOLVED", version: "4" }));
  await assignTicket(7, emptyForm, form({ assigneeId: id, version: "4" }));
  await classifyTicket(7, emptyForm, form({ category: "NETWORK", priority: "URGENT", version: "0" }));
  expect(sent()).toEqual([
    ["PUT", "/api/tickets/7/status", { status: "RESOLVED", version: 4 }],
    ["PUT", "/api/tickets/7/assignee", { assigneeId: id, version: 4 }],
    ["PUT", "/api/tickets/7/classification", { category: "NETWORK", priority: "URGENT", version: 0 }],
  ]);
  api.mockResolvedValue({ ok: false, failure: "conflict" });
  refresh.mockClear();
  const choice = { category: "NETWORK", priority: "URGENT" };
  expect(await classifyTicket(7, emptyForm, form({ ...choice, version: "4" }))).toMatchObject({ failure: "conflict", values: choice });
  expect(refresh).toHaveBeenCalledTimes(1);
});

test("a rating needs a score, not a comment", async () => {
  await rateTicket(7, emptyForm, form({ score: "4", comment: " " }));
  await rateTicket(7, emptyForm, form({ score: "1", comment: "slow" }));
  expect(sent()).toEqual([
    ["PUT", "/api/tickets/7/rating", { score: 4, comment: null }],
    ["PUT", "/api/tickets/7/rating", { score: 1, comment: "slow" }],
  ]);
  expect(await rateTicket(7, emptyForm, form({ comment: "typed" }))).toMatchObject({
    errors: { score: { key: "required" } },
    values: { comment: "typed" },
  });
  expect((await rateTicket(7, emptyForm, form({ score: "6" }))).errors.score).toBeDefined();
  expect(api).toHaveBeenCalledTimes(2);
});

test("a file is deleted by its id only", async () => {
  await deleteFile(7, emptyForm, form({ id }));
  expect(sent()).toEqual([["DELETE", `/api/tickets/7/attachments/${id}`, undefined]]);
  expect(await deleteFile(7, emptyForm, form({ id: "../8" }))).toMatchObject({ failure: "invalid" });
  expect(api).toHaveBeenCalledTimes(1);
});

test("nothing that fails the checks reaches the API", async () => {
  const names = { nameFr: "a", nameAr: "b", nameEn: "c" };
  const answers = [
    await createTicket(emptyForm, form({ category: "x" })),
    await sendReply(7, emptyForm, form({ body: " " })),
    await sendReply("7/../8" as unknown as number, emptyForm, form({ body: "x" })),
    await moveTicket(7, emptyForm, form({ status: "x" })),
    await assignTicket(7, emptyForm, form({ assigneeId: "x" })),
    await saveEntity(null, emptyForm, form({ ...names, nameAr: "" })),
    await saveEntity("../users", emptyForm, form(names)),
    await setUserEntity("../x", emptyForm, form({ entityId: "" })),
  ];
  for (const { attempt, failure, errors } of answers) {
    expect(attempt).toBe(1);
    expect(failure === "invalid" || Object.keys(errors).length > 0).toBe(true);
  }
  expect(api).not.toHaveBeenCalled();
});

test("linking reads numbers the way people write them", async () => {
  expect(await linkTickets(7, emptyForm, form({ numbers: " 12, n°15،18\n12 #20 " }))).toMatchObject({ done: true, values: {} });
  expect(sent()).toEqual([["POST", "/api/tickets/7/linked", { numbers: [12, 15, 18, 20] }]]);
  api.mockClear();
  const tooMany = Array.from({ length: 101 }, (_, index) => index + 1).join(" ");
  for (const numbers of ["", " , ", "12 and 13", "0", "1.5", "-3", tooMany]) {
    expect(await linkTickets(7, emptyForm, form({ numbers }))).toMatchObject({ errors: { numbers: { text: "numbersInvalid" } }, values: { numbers: numbers.trim() } });
  }
  expect(api).not.toHaveBeenCalled();
});

test("refused links are said at the field, and what was typed stays", async () => {
  api.mockResolvedValue({ ok: false, failure: "conflict", refused: [{ number: 12, reason: "NOT_OPEN" }, { number: 15, reason: "UNKNOWN" }, { number: 18, reason: "NOT_OPEN" }] });
  const state = await linkTickets(7, emptyForm, form({ numbers: "12 15 18" }));
  expect(state).toMatchObject({ errors: { numbers: { text: "refused.NOT_OPEN refused.UNKNOWN" } }, values: { numbers: "12 15 18" } });
  expect(state.failure).toBeUndefined();
  api.mockResolvedValue({ ok: false, failure: "unavailable" });
  expect(await linkTickets(7, emptyForm, form({ numbers: "12" }))).toMatchObject({ failure: "unavailable", values: { numbers: "12" } });
});

test("a ticket leaves its main ticket by its own number", async () => {
  await unlinkTicket(emptyForm, form({ ticket: "41" }));
  expect(sent()).toEqual([["DELETE", "/api/tickets/41/main", undefined]]);
  expect(await unlinkTicket(emptyForm, form({ ticket: "41/../7" }))).toMatchObject({ failure: "invalid" });
  expect(api).toHaveBeenCalledTimes(1);
});
