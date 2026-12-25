import { createTranslator, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";
import NewTicketPage from "@/app/[locale]/(app)/tickets/new/page";
import type { Service } from "@/lib/api";
import messages from "@/messages/en.json";

const { api, me } = vi.hoisted(() => ({ api: vi.fn<(path: string) => Promise<unknown>>(), me: { role: "REQUESTER" } }));
vi.mock("@/lib/api", () => ({
  api,
  getMe: async () => ({ ok: true, data: { id: "r", role: me.role, entity: { id: "e", nameFr: "f", nameAr: "a", nameEn: "Institution A" } } }),
}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next/navigation", async (original) => ({ ...(await original<object>()), useRouter: () => ({}) }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async () => createTranslator({ locale: "en", messages }),
}));

const id = (last: number) => `10000000-0000-4000-8000-00000000000${last}`;
const service = (last: number, changes: Partial<Service>): Service => ({
  id: id(last), nameFr: "f", nameAr: "a", nameEn: `Service ${last}`, descriptionFr: "f", descriptionAr: "a", descriptionEn: `About ${last}`,
  hintFr: "f", hintAr: "a", hintEn: "First point\r\n\nSecond point", category: "OTHER", priority: "LOW", icon: "OTHER", position: last, active: true, version: 1,
  ...changes,
});
const services = [service(1, { category: "NETWORK", priority: "HIGH", icon: "NETWORK" }), service(2, {})];
const words = messages.serviceChoice;

beforeEach(() => {
  me.role = "REQUESTER";
  api.mockReset().mockResolvedValue({ ok: true, data: services });
});

async function render(search: Record<string, string> = {}) {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      {await NewTicketPage({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve(search) })}
    </NextIntlClientProvider>,
  );
  const chosen = (name: string) => html.match(new RegExp(`<select[^>]*name="${name}".*?</select>`))?.[0].match(/value="([^"]*)" selected/)?.[1];
  const hidden = html.match(/<input type="hidden" name="category" value="([^"]*)"/)?.[1];
  return { html, hasForm: html.includes('name="description"'), serviceId: chosen("serviceId"), category: chosen("category") ?? hidden, asksCategory: /<select[^>]*name="category"/.test(html), priority: chosen("priority") };
}

test("a new ticket starts with the services, each one an address", async () => {
  const { html, hasForm } = await render();
  expect(hasForm).toBe(false);
  for (const choice of [id(1), id(2), "none"]) expect(html).toContain(`href="/en/tickets/new?service=${choice}"`);
  expect(html).toContain("About 2");
  expect(html).not.toContain(words.goneTitle);
});

test("the chosen service brings its points, category and priority", async () => {
  const { html, ...fields } = await render({ service: id(1) });
  expect(fields).toEqual({ hasForm: true, serviceId: id(1), category: "NETWORK", priority: "HIGH", asksCategory: false });
  // In the page itself, for browsers without JavaScript
  expect(html).toMatch(/<input type="hidden" name="requestId" value="[0-9a-f-]{36}"/);
  for (const meaning of Object.values(messages.newTicket.priorities)) expect(html).toContain(meaning);
  // An empty line is not a point
  expect([...html.matchAll(/<li[^>]*>([^<]*)<\/li>/g)].map(([, point]) => point)).toEqual(["First point", "Second point"]);
});

test("without a service the form is the plain one, and a help article still gives its category", async () => {
  expect(await render({ service: "none" })).toMatchObject({ hasForm: true, serviceId: "", category: "", priority: "NORMAL", asksCategory: true });
  expect(await render({ category: "WEBSITE" })).toMatchObject({ hasForm: true, serviceId: "", category: "WEBSITE" });
  expect(await render({ category: "x" })).toMatchObject({ hasForm: false });
});

test("a service that is not offered is said, with the others to choose from", async () => {
  for (const unknown of [id(9), "x"]) {
    const { html, hasForm } = await render({ service: unknown });
    expect(hasForm).toBe(false);
    expect(html).toContain(words.goneTitle);
    expect(html).toContain(`service=${id(1)}`);
  }
});

test("a ticket can be opened when the catalogue cannot be had", async () => {
  api.mockResolvedValue({ ok: false, failure: "unavailable" });
  expect(await render({ service: id(1) })).toMatchObject({ hasForm: true, serviceId: undefined, category: "" });
});

// ---- For somebody on the phone ----

const caller = { id: id(5), name: "Demandeur A", entity: { id: "e", nameFr: "f", nameAr: "a", nameEn: "Institution B" } };
const open = { number: 41, subject: "Printer", status: "NEW", priority: "LOW", createdAt: "2026-08-22T10:00:00Z", dueAt: "2026-08-22T10:00:00Z", overdue: false, resolvedAt: null, neededOn: null, neededBeforeDue: false };

function answer(answers: Record<string, unknown>) {
  me.role = "AGENT";
  api.mockImplementation(async (path) => (path in answers ? { ok: true, data: answers[path] } : { ok: false, failure: "notFound" }));
}

test("an agent first says whose ticket it is", async () => {
  answer({ "/api/services": services, "/api/requesters?q=a+%26+b": [caller] });
  const first = await render({ category: "NETWORK" });
  expect(api.mock.calls).toEqual([["/api/services"]]);
  expect(first.html).toContain('name="name"');
  expect(first.html).not.toContain(messages.forCaller.nobody);
  const { html, hasForm } = await render({ name: " a & b ", category: "NETWORK" });
  expect(hasForm).toBe(false);
  expect(html).toContain("Institution B");
  expect(html).toContain(`href="/en/tickets/new?for=${id(5)}&amp;category=NETWORK"`);
});

test("then sees what that person already has open, and keeps the person through the choice of the service", async () => {
  answer({ "/api/services": services, [`/api/requesters/${id(5)}`]: { ...caller, openTickets: [open] } });
  const tiles = await render({ for: id(5) });
  expect(tiles.html).toContain(messages.forCaller.openTickets);
  expect(tiles.html).toContain('href="/en/tickets/41"');
  expect(tiles.html).toContain(`href="/en/tickets/new?for=${id(5)}&amp;service=${id(1)}"`);
  const form = await render({ for: id(5), service: id(1) });
  expect(form.html).toContain(`<input type="hidden" name="requesterId" value="${id(5)}"/>`);
  expect(form.html).not.toContain(messages.forCaller.openTickets);
  // Somebody who left, or an address that makes no sense: back to the search
  for (const gone of [id(9), "../users"]) expect(await render({ for: gone, service: id(1) })).toMatchObject({ hasForm: false, html: expect.stringContaining('name="name"') });
});

test("for a requester nothing of it exists", async () => {
  const { html } = await render({ for: id(5), name: "x", service: id(1) });
  expect(html).not.toContain("requesterId");
  expect(html).not.toContain('name="name"');
  expect(api.mock.calls.map(([path]) => path)).toEqual(["/api/services"]);
});
