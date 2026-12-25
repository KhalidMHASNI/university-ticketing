import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as actions from "@/app/[locale]/(app)/admin/actions";
import type { Write } from "@/lib/api";
import { emptyForm } from "@/lib/form";

const { api, refresh } = vi.hoisted(() => ({
  api: vi.fn<(path: string, init: Write) => Promise<unknown>>(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "ar", getTranslations: async () => (key: string) => key }));

const id = "10000000-0000-4000-8000-000000000001";
const announcement = { level: "WARNING", textFr: "a", textAr: "b", textEn: "c", startsAt: "2026-08-01T13:00", endsAt: "", mainNumber: "", version: "3" };
const article = { category: "OTHER", titleFr: "a", titleAr: "b", titleEn: "c", bodyFr: "d", bodyAr: "e", bodyEn: "f", version: "3" };
const hours = { URGENT: "4", HIGH: "24", NORMAL: "72", LOW: "2000", version: "3" };

beforeEach(() => api.mockResolvedValue({ ok: true, data: undefined }));
afterEach(() => vi.resetAllMocks());

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const sent = () => api.mock.calls.map(([path, init]) => [init.method, path, init.body]);

test("an announcement is typed in Moroccan time and sent in UTC", async () => {
  await actions.saveAnnouncement(id, emptyForm, form({ ...announcement, endsAt: "2026-12-01T13:00" }));
  await actions.saveAnnouncement(id, emptyForm, form(announcement));
  expect(sent()).toEqual([
    ["PUT", `/api/announcements/${id}`, { ...announcement, startsAt: "2026-08-01T12:00:00.000Z", endsAt: "2026-12-01T13:00:00.000Z", mainNumber: null, version: 3 }],
    ["PUT", `/api/announcements/${id}`, { ...announcement, startsAt: "2026-08-01T12:00:00.000Z", endsAt: null, mainNumber: null, version: 3 }],
  ]);
});

test("the main ticket of an announcement is a number, and an open one", async () => {
  const answer = (mainNumber: string) => actions.saveAnnouncement(id, emptyForm, form({ ...announcement, mainNumber }));
  const refused = { failure: undefined, errors: { mainNumber: { text: "invalidMain" } }, values: { mainNumber: "12" } };
  expect((await answer("twelve")).errors).toEqual(refused.errors);
  expect(api).not.toHaveBeenCalled();
  expect(await answer("12")).toMatchObject({ done: true });
  expect(sent()[0]![2]).toMatchObject({ mainNumber: 12 });
  api.mockResolvedValue({ ok: false, failure: "invalid" });
  expect(await answer("12")).toMatchObject(refused);
  // Somebody else changed the announcement: that is not about the ticket
  api.mockResolvedValue({ ok: false, failure: "conflict" });
  expect(await answer("12")).toMatchObject({ failure: "conflict", message: "conflict" });
});

test("dates that make no sense are explained and stay in the form", async () => {
  const answer = (fields: object) => actions.saveAnnouncement(id, emptyForm, form({ ...announcement, ...fields }));
  expect(await answer({ endsAt: "2026-08-01T13:00" })).toMatchObject({
    errors: { endsAt: { text: "endBeforeStart" } },
    values: { startsAt: "2026-08-01T13:00", endsAt: "2026-08-01T13:00" },
  });
  expect((await answer({ startsAt: "2026-02-30T10:00" })).errors).toEqual({ startsAt: { text: "invalidDate" } });
  expect((await answer({ startsAt: "" })).errors).toEqual({ startsAt: { key: "required" } });
  expect((await answer({ endsAt: "later" })).errors).toEqual({ endsAt: { text: "invalidDate" } });
  expect(api).not.toHaveBeenCalled();
});

test("the button decides whether an article is published", async () => {
  await actions.saveArticle(id, null, emptyForm, form({ ...article, published: "true" }));
  await actions.saveArticle(id, null, emptyForm, form({ ...article, published: "false" }));
  expect(sent().map(([, , body]) => body)).toEqual([{ ...article, version: 3, published: true }, { ...article, version: 3, published: false }]);
  expect(await actions.saveArticle(id, null, emptyForm, form(article))).toMatchObject({ failure: "invalid" });
  expect(api).toHaveBeenCalledTimes(2);
});

test("an article made from a proposal says so", async () => {
  const fresh: Record<string, string> = { ...article };
  delete fresh.version;
  await expect(actions.saveArticle(null, id, emptyForm, form({ ...fresh, published: "false" }))).rejects.toMatchObject({
    digest: expect.stringContaining("/admin/articles?done=created;"),
  });
  expect(sent()).toEqual([["POST", `/api/articles?proposal=${id}`, { ...fresh, published: false }]]);
});

test("only the ticked tickets are handed over, and the page says when some were not", async () => {
  const ticked = { to: "none", "ticket-12": "on", "ticket-15": "on", "ticket-x": "on" };
  api.mockResolvedValue({ ok: true, data: { count: 2 } });
  expect(await actions.moveTickets(id, emptyForm, form(ticked))).toMatchObject({ done: true });
  expect(sent()).toEqual([["POST", "/api/workload/moves", { from: id, to: null, numbers: [12, 15] }]]);
  api.mockResolvedValue({ ok: true, data: { count: 1 } });
  expect(await actions.moveTickets(null, emptyForm, form({ ...ticked, to: id }))).toMatchObject({ failure: "conflict", message: "someLeft" });
  expect(api).toHaveBeenCalledTimes(2);

  // What was ticked comes back, so that nothing else moves the next time
  expect(await actions.moveTickets(id, emptyForm, form({ to: "", "ticket-12": "on" }))).toMatchObject({ errors: { to: { key: "required" } }, values: { "ticket-12": "on" } });
  expect(await actions.moveTickets(id, emptyForm, form({ to: "none" }))).toMatchObject({ message: "noneTicked" });
  expect(await actions.moveTickets("x", emptyForm, form(ticked))).toMatchObject({ failure: "invalid" });
  expect(await actions.moveTickets(id, emptyForm, form({ ...ticked, to: "me" }))).toMatchObject({ failure: "invalid" });
  expect(api).toHaveBeenCalledTimes(2);
});

test("a service is sent whole, whether it is saved or switched off", async () => {
  const texts = { nameFr: "a", nameAr: "b", nameEn: "c", descriptionFr: "d", descriptionAr: "e", descriptionEn: "f", hintFr: "g\nh", hintAr: "i\n\nk", hintEn: "j\nl" };
  const service = { ...texts, category: "NETWORK", priority: "HIGH", icon: "VIDEO", position: "0", version: "3" };
  await actions.saveService(id, emptyForm, form({ ...service, active: "false" }));
  expect(sent()).toEqual([["PUT", `/api/services/${id}`, { ...service, position: 0, active: false, version: 3 }]]);
  for (const position of ["", "-1", "1001", "1.5"]) {
    const { errors, values } = await actions.saveService(id, emptyForm, form({ ...service, position, active: "true" }));
    expect([Object.keys(errors), values.nameFr]).toEqual([["position"], "a"]);
  }
  // Each point has its translations
  const uneven = await actions.saveService(id, emptyForm, form({ ...service, hintAr: "i", active: "true" }));
  expect(Object.keys(uneven.errors)).toEqual(["hintAr"]);
  expect(await actions.saveService(id, emptyForm, form(service))).toMatchObject({ failure: "invalid" });
  expect(await actions.saveService(id, emptyForm, form({ ...service, icon: "LOGO", active: "true" }))).toMatchObject({ errors: { icon: { key: "required" } } });
  expect(api).toHaveBeenCalledTimes(1);
});

test("hours are whole numbers within the limits of the API", async () => {
  await actions.saveSla(emptyForm, form(hours));
  expect(sent()).toEqual([["PUT", "/api/settings/sla", { URGENT: 4, HIGH: 24, NORMAL: 72, LOW: 2000, version: 3 }]]);
  for (const value of ["", "0", "2001", "1.5", "-1", "1e3", "x"]) {
    const { errors, values } = await actions.saveSla(emptyForm, form({ ...hours, HIGH: value }));
    expect([Object.keys(errors), values.HIGH]).toEqual([["HIGH"], value]);
  }
  expect(api).toHaveBeenCalledTimes(1);
});

test("reminders and closing are off when left empty", async () => {
  await actions.saveFollowUp(emptyForm, form({ remindAfterDays: "3", closeAfterDays: "", version: "4" }));
  expect(sent()).toEqual([["PUT", "/api/settings/follow-up", { remindAfterDays: 3, closeAfterDays: null, version: 4 }]]);
  const { errors } = await actions.saveFollowUp(emptyForm, form({ remindAfterDays: "0", closeAfterDays: "2" }));
  expect(Object.keys(errors)).toEqual(["remindAfterDays", "closeAfterDays"]);
  expect(api).toHaveBeenCalledTimes(1);
});

test("adding and deleting end on the list, a problem stays where it is", async () => {
  const add = () => actions.saveTemplate(null, emptyForm, form({ title: "a", body: "b" }));
  const remove = () => actions.deleteTemplate(id, emptyForm);
  await expect(add()).rejects.toMatchObject({ digest: expect.stringContaining(";/ar/admin/templates?done=created;") });
  await expect(remove()).rejects.toMatchObject({ digest: expect.stringContaining(";/ar/admin/templates?done=deleted;") });
  expect(sent()).toEqual([
    ["POST", "/api/templates", { title: "a", body: "b" }],
    ["DELETE", `/api/templates/${id}`, undefined],
  ]);
  api.mockResolvedValue({ ok: false, failure: "forbidden" });
  expect(await add()).toMatchObject({ failure: "forbidden", values: { title: "a", body: "b" } });
  expect(await remove()).toMatchObject({ failure: "forbidden" });
});

test("ids that are not ids never reach the API", async () => {
  for (const answer of [
    await actions.saveTemplate("../users", emptyForm, form({ title: "a", body: "b" })),
    await actions.saveAnnouncement("x", emptyForm, form(announcement)),
    await actions.saveArticle("x", null, emptyForm, form({ ...article, published: "true" })),
    await actions.saveArticle(null, "x&published=true", emptyForm, form({ ...article, published: "true" })),
    await actions.refuseProposal("../articles", emptyForm),
    await actions.settleSearch("x", emptyForm),
    await actions.deleteTemplate("x", emptyForm),
    await actions.deleteAnnouncement("x", emptyForm),
    await actions.deleteArticle("../entities", emptyForm),
  ]) {
    expect(answer).toMatchObject({ attempt: 1, failure: "invalid" });
  }
  expect(api).not.toHaveBeenCalled();
});

test("access is closed for the person of the row only", async () => {
  await actions.setUserActive(id, false, emptyForm);
  expect(sent()).toEqual([["PUT", `/api/users/${id}/active`, { active: false }]]);
  expect(await actions.setUserActive("../entities", false, emptyForm)).toMatchObject({ failure: "invalid" });
  expect(api).toHaveBeenCalledTimes(1);
});

test("a form says which version it was filled from, and a newer one is not overwritten", async () => {
  const save = (fields: Record<string, string>) => actions.saveTemplate(id, emptyForm, form({ title: "a", body: "b", ...fields }));
  await save({ version: "3" });
  expect(sent()).toEqual([["PUT", `/api/templates/${id}`, { title: "a", body: "b", version: 3 }]]);

  api.mockResolvedValue({ ok: false, failure: "conflict" });
  // The message, and what was typed: the page behind it has been read again
  expect(await save({ version: "3" })).toMatchObject({ failure: "conflict", message: "conflict", values: { title: "a", body: "b" } });
  expect(refresh).toHaveBeenCalledTimes(2);

  // Without JavaScript the page is built again after a mistake: the version must stay the old one
  expect(await save({ version: "3", title: "" })).toMatchObject({ errors: { title: { key: "required" } }, values: { version: "3" } });
  for (const fields of [{}, { version: "" }, { version: "x" }] as Record<string, string>[]) {
    expect(await save(fields)).toMatchObject({ failure: "invalid" });
  }
  expect(api).toHaveBeenCalledTimes(2);
});

test("an entity that is still used stays, and the page says why", async () => {
  expect(await actions.deleteEntity(id, emptyForm)).toMatchObject({ done: true });
  expect(sent()).toEqual([["DELETE", `/api/entities/${id}`, undefined]]);
  api.mockResolvedValue({ ok: false, failure: "conflict" });
  expect(await actions.deleteEntity(id, emptyForm)).toMatchObject({ failure: "conflict", message: "inUse" });
  api.mockClear();
  expect(await actions.deleteEntity("x", emptyForm)).toMatchObject({ failure: "invalid" });
  expect(api).not.toHaveBeenCalled();
});
