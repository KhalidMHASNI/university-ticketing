import { createTranslator, NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import AnnouncementPage from "@/app/[locale]/(app)/admin/announcements/[id]/page";
import AnnouncementsPage from "@/app/[locale]/(app)/admin/announcements/page";
import ArticlePage from "@/app/[locale]/(app)/admin/articles/[id]/page";
import ArticlesPage from "@/app/[locale]/(app)/admin/articles/page";
import AuditPage from "@/app/[locale]/(app)/admin/audit/page";
import CalendarPage from "@/app/[locale]/(app)/admin/calendar/page";
import EntitiesPage from "@/app/[locale]/(app)/admin/entities/page";
import ServicePage from "@/app/[locale]/(app)/admin/services/[id]/page";
import ServicesPage from "@/app/[locale]/(app)/admin/services/page";
import SlaPage from "@/app/[locale]/(app)/admin/sla/page";
import TemplatePage from "@/app/[locale]/(app)/admin/templates/[id]/page";
import TemplatesPage from "@/app/[locale]/(app)/admin/templates/page";
import UsersPage from "@/app/[locale]/(app)/admin/users/page";
import HandOverPage from "@/app/[locale]/(app)/admin/workload/[person]/page";
import WorkloadPage from "@/app/[locale]/(app)/admin/workload/page";
import HelpArticlePage from "@/app/[locale]/(app)/help/[id]/page";
import HelpPage from "@/app/[locale]/(app)/help/page";
import type { Article, Role } from "@/lib/api";
import messages from "@/messages/en.json";

const { api, user } = vi.hoisted(() => ({
  api: vi.fn<(path: string, init?: unknown) => Promise<unknown>>(),
  user: { role: "ADMIN" as Role },
}));
vi.mock("@/lib/api", () => ({ api, getMe: async () => ({ ok: true, data: { id: "u", name: "Agent A", email: null, entity: null, role: user.role } }), getRole: async () => user.role }));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async (options?: string | { namespace: string }) =>
    createTranslator({ locale: "en", messages, namespace: (typeof options === "object" ? options.namespace : options) as "help" }),
}));

const id = "10000000-0000-4000-8000-000000000001";
const props = <Params extends object>(params: Params, search = {}) => ({
  params: Promise.resolve({ locale: "en", ...params }),
  searchParams: Promise.resolve(search),
});
const show = (page: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
      {page}
    </NextIntlClientProvider>,
  );

afterEach(() => vi.resetAllMocks());

const pages = {
  entities: () => EntitiesPage(),
  users: () => UsersPage(),
  workload: () => WorkloadPage(),
  handOver: () => HandOverPage(props({ person: "none" })),
  templates: () => TemplatesPage(props({})),
  template: () => TemplatePage(props({ id: "new" })),
  announcements: () => AnnouncementsPage(props({})),
  announcement: () => AnnouncementPage(props({ id: "new" })),
  articles: () => ArticlesPage(props({})),
  article: () => ArticlePage(props({ id: "new" })),
  services: () => ServicesPage(props({})),
  service: () => ServicePage(props({ id: "new" })),
  calendar: () => CalendarPage(props({})),
  sla: () => SlaPage(),
  audit: () => AuditPage(props({})),
};

test.each(Object.entries(pages))("%s: not there for others, who do not make it ask for anything", async (_, page) => {
  for (const role of ["AGENT", "REQUESTER"] as const) {
    user.role = role;
    await expect(page()).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  }
  expect(api).not.toHaveBeenCalled();

  user.role = "ADMIN";
  api.mockResolvedValue({ ok: false, failure: "unavailable" });
  expect((await page()).props).toEqual({ failure: "unavailable" });
  expect(api).toHaveBeenCalled();
});

const article: Article = {
  id,
  category: "NETWORK",
  titleFr: "fr",
  titleAr: "ar",
  titleEn: "Campus Wi-Fi",
  bodyFr: "fr",
  bodyAr: "ar",
  bodyEn: "<img src=x onerror=alert(1)>\n\n- <b>one</b>",
  published: true,
  version: 1,
};
const draft = { ...article, id: id.replace("1", "2"), titleEn: "Unfinished", published: false };

test("the help centre never shows a draft, and shows a text as text", async () => {
  user.role = "ADMIN";
  api.mockResolvedValue({ ok: true, data: [article, draft] });
  const list = show(await HelpPage(props({})));
  expect(list).toContain("Campus Wi-Fi");
  expect(list).not.toContain("Unfinished");
  await expect(HelpArticlePage(props({ id: draft.id }))).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });

  const page = show(await HelpArticlePage(props({ id })));
  expect(page).toContain("&lt;img src=x onerror=alert(1)&gt;");
  expect(page).toMatch(/<li[^>]*>&lt;b&gt;one&lt;\/b&gt;<\/li>/);
  expect(page).not.toMatch(/<img|<b>/);
});

test("only a requester is sent on to a new ticket, in the category of the article", async () => {
  api.mockResolvedValue({ ok: true, data: [article] });
  user.role = "REQUESTER";
  expect(show(await HelpArticlePage(props({ id })))).toContain("/tickets/new?category=NETWORK");
  user.role = "AGENT";
  expect(show(await HelpArticlePage(props({ id })))).not.toContain("/tickets/new");
});

test("the tickets of somebody can go to the other agents or to nobody, not to who is no longer an agent", async () => {
  user.role = "ADMIN";
  const load = (person: object | null, agent: boolean, open: number) => ({ person, agent, open, waiting: 0, late: 0 });
  const loads = [load(null, false, 2), load({ id, name: "Agent B" }, true, 1), load({ id: "b", name: "Agent C" }, true, 0), load({ id: "c", name: "Left" }, false, 4)];
  const ticket = { number: 12, subject: "Printer", status: "NEW", priority: "LOW", createdAt: "2026-12-20T10:00:00Z", dueAt: "2026-12-30T10:00:00Z", overdue: false, resolvedAt: null };
  api.mockImplementation(async (path) => ({ ok: true, data: path === "/api/workload" ? loads : [ticket] }));

  const list = show(await WorkloadPage());
  expect(list).toContain(`/admin/workload/${id}`);
  expect(list).toContain("/admin/workload/none");
  expect(list).not.toContain("/admin/workload/b");
  expect(list.match(/No longer an agent/g)).toHaveLength(1);

  const page = show(await HandOverPage(props({ person: id })));
  expect(page).toMatch(/<input type="checkbox"[^>]*name="ticket-12"[^>]*checked=""/);
  expect([...page.matchAll(/<option value="([^"]*)"/g)].map(([, value]) => value)).toEqual(["", "b", "none"]);
  expect(api).toHaveBeenCalledWith(`/api/workload/tickets?assignee=${id}`);
  expect([...show(await HandOverPage(props({ person: "none" }))).matchAll(/<option value="([^"]*)"/g)].map(([, value]) => value)).toEqual(["", id, "b"]);
  await expect(HandOverPage(props({ person: "x" }))).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
});

test("a search that finds nothing is counted, once and for all categories only", async () => {
  user.role = "REQUESTER";
  api.mockResolvedValue({ ok: true, data: [article] });
  const missed = () => api.mock.calls.filter(([path]) => path === "/api/missed-searches").map(([, init]) => init);
  await HelpPage(props({}, { q: "wi-fi" }));
  await HelpPage(props({}, { q: "scanner", category: "NETWORK" }));
  expect(missed()).toEqual([]);
  await HelpPage(props({}, { q: "scanner" }));
  expect(missed()).toEqual([{ method: "POST", body: { words: "scanner" } }]);
});

test("administrators see what is proposed, what does not help and what is missing", async () => {
  user.role = "ADMIN";
  const at = "2026-12-23T10:00:00Z";
  const proposal = { id: id.replace("1", "3"), ticketNumber: 12, category: "HARDWARE", language: "ar", title: "الطابعة", body: "نص", proposedBy: { id: "a", name: "Agent B" }, at };
  const answers: Record<string, unknown> = {
    "/api/articles": [article, draft],
    "/api/article-proposals": [proposal],
    "/api/article-feedback": [{ articleId: id, helpful: 1, notHelpful: 4 }],
    "/api/missed-searches": [{ id, words: "projector", times: 3, lastAt: at }],
  };
  api.mockImplementation(async (path) => ({ ok: true, data: answers[path] }));
  const list = show(await ArticlesPage(props({})));
  expect(list).toContain(`/admin/articles/new?proposal=${proposal.id}`);
  expect(list).toContain("Yes: 1, no: 4");
  expect(list.match(/Needs work/g)).toHaveLength(1);
  expect(list).toContain("projector");
  expect(list).toContain("3 times");

  const page = show(await ArticlePage(props({ id: "new" }, { proposal: proposal.id })));
  expect(page).toMatch(/name="titleAr"[^>]*value="الطابعة"/);
  expect(page).toMatch(/<option value="HARDWARE" selected="">/);
  expect(page).toContain('href="/en/tickets/12"');
  await expect(ArticlePage(props({ id: "new" }, { proposal: "gone" }))).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
});

test("the audit log names what still exists and keeps the request as it was", async () => {
  user.role = "ADMIN";
  const path = `/api/entities/${id}`;
  const entry = (number: number, method: string, path: string) => ({ id: number, actor: { id: "a", name: "Agent B" }, method, path, at: "2026-12-23T10:00:00Z" });
  const items = [entry(3, "PUT", path), entry(2, "PUT", path.replace("1", "2")), entry(1, "PATCH", "/api/later")];
  api.mockImplementation(async (asked) => {
    if (asked.startsWith("/api/audit")) return { ok: true, data: { items, page: 0, totalPages: 1, totalItems: 3 } };
    if (asked === "/api/entities") return { ok: true, data: [{ id, nameFr: "Établissement A", nameAr: "المؤسسة أ", nameEn: "Institution A" }] };
    return { ok: false, failure: "unavailable" };
  });
  const text = show(await AuditPage(props({}))).replace(/[\u2068\u2069]/g, "");
  expect(text).toContain("Agent B changed the entity “Institution A”.");
  expect(text).toContain("Agent B changed an entity.");
  expect(text).toContain("Agent B made another change.");
  expect(text).toContain(`PUT ${path}`);
  expect(text).toContain("PATCH /api/later");
});

test("the audit log says who opened a ticket or a file", async () => {
  user.role = "ADMIN";
  const entry = (number: number, path: string) => ({ id: number, actor: { id: "a", name: "Agent B" }, method: "GET", path, at: "2026-12-23T10:00:00Z" });
  const items = [entry(2, `/api/tickets/12/attachments/${id}`), entry(1, "/api/tickets/12")];
  api.mockResolvedValue({ ok: true, data: { items, page: 0, totalPages: 2, totalItems: 60 } });
  const text = show(await AuditPage(props({}, { view: "reads", ticket: "12" }))).replace(/[\u2068\u2069]/g, "");
  expect(api).toHaveBeenCalledWith("/api/audit/reads?page=0&ticket=12");
  expect(text).toContain("Agent B downloaded a file of ticket no. 12.");
  expect(text).toContain("Agent B opened ticket no. 12.");
  expect(text).toContain("/admin/audit?view=reads&amp;ticket=12&amp;page=2");
  await expect(AuditPage(props({}, { view: "reads", ticket: "1 OR 1" }))).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
});

test("somebody without access is shown with the tickets they still have, and nobody can shut themselves out", async () => {
  user.role = "ADMIN";
  const person = { id, name: "Agent B", email: null, role: null, entity: null, active: false, openTickets: 3 };
  api.mockImplementation(async (asked) => ({
    ok: true,
    data: asked === "/api/users" ? [person, { ...person, id: "u", name: "Agent A", role: "ADMIN", active: true, openTickets: 0 }] : [],
  }));
  const text = show(await UsersPage());
  expect(text).toContain("No access");
  expect(text).toContain("3 open tickets assigned");
  expect(text).toContain(`/admin/workload/${id}`);
  expect(text).toContain("Give access back");
  expect(text).not.toContain("Close access");
});
