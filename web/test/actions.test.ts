import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { saveEntity, setUserEntity } from "@/app/[locale]/(app)/admin/actions";
import { addNote, assignTicket, createTicket, moveTicket, sendReply } from "@/app/[locale]/(app)/tickets/actions";
import type { Write } from "@/lib/api";
import { emptyForm } from "@/lib/form";

const { api, refresh } = vi.hoisted(() => ({
  api: vi.fn<(path: string, init: Write) => Promise<unknown>>(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "ar" }));

const id = "10000000-0000-4000-8000-000000000001";

beforeEach(() => api.mockResolvedValue({ ok: true, data: { number: 7 } }));
afterEach(() => vi.resetAllMocks());

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const sent = () => api.mock.calls.map(([path, init]) => [init.method, path, init.body]);

test("a reply goes to the requester, a note does not", async () => {
  await sendReply(7, emptyForm, form({ body: "hello", internal: "true" }));
  await addNote(7, emptyForm, form({ body: "secret", internal: "false" }));
  expect(sent()).toEqual([
    ["POST", "/api/tickets/7/messages", { body: "hello", internal: false }],
    ["POST", "/api/tickets/7/messages", { body: "secret", internal: true }],
  ]);
});

test("a success refreshes the page, a conflict too but keeps the text", async () => {
  expect(await sendReply(7, emptyForm, form({ body: "x" }))).toMatchObject({ attempt: 1, done: true, values: {} });
  expect(refresh).toHaveBeenCalledTimes(1);
  api.mockResolvedValue({ ok: false, failure: "conflict" });
  expect(await sendReply(7, emptyForm, form({ body: "x" }))).toMatchObject({ failure: "conflict", values: { body: "x" } });
  expect(refresh).toHaveBeenCalledTimes(2);
});

test("other problems keep the text and leave the page alone", async () => {
  const fields = { category: "OTHER", priority: "LOW", subject: "s", description: "d" };
  for (const failure of ["invalid", "unauthorized", "forbidden", "notFound", "unavailable"]) {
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
  expect(sent()).toEqual([["POST", "/api/tickets", fields]]);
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
