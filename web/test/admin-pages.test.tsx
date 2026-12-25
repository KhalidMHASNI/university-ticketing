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
import HelpArticlePage from "@/app/[locale]/(app)/help/[id]/page";
import HelpPage from "@/app/[locale]/(app)/help/page";
import type { Article, Role } from "@/lib/api";
import messages from "@/messages/en.json";

const { api, user } = vi.hoisted(() => ({
  api: vi.fn<(path: string) => Promise<unknown>>(),
  user: { role: "ADMIN" as Role },
}));
vi.mock("@/lib/api", () => ({ api, getMe: async () => ({ ok: true, data: { id: "u", name: "Imane", email: null, entity: null, role: user.role } }), getRole: async () => user.role }));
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

test("the audit log names what still exists and keeps the request as it was", async () => {
  user.role = "ADMIN";
  const path = `/api/entities/${id}`;
  const entry = (number: number, method: string, path: string) => ({ id: number, actor: { id: "a", name: "Karim" }, method, path, at: "2026-12-23T10:00:00Z" });
  const items = [entry(3, "PUT", path), entry(2, "PUT", path.replace("1", "2")), entry(1, "PATCH", "/api/later")];
  api.mockImplementation(async (asked) => {
    if (asked.startsWith("/api/audit")) return { ok: true, data: { items, page: 0, totalPages: 1, totalItems: 3 } };
    if (asked === "/api/entities") return { ok: true, data: [{ id, nameFr: "Droit", nameAr: "الحقوق", nameEn: "Law" }] };
    return { ok: false, failure: "unavailable" };
  });
  const text = show(await AuditPage(props({}))).replace(/[\u2068\u2069]/g, "");
  expect(text).toContain("Karim changed the entity “Law”.");
  expect(text).toContain("Karim changed an entity.");
  expect(text).toContain("Karim made another change.");
  expect(text).toContain(`PUT ${path}`);
  expect(text).toContain("PATCH /api/later");
});

test("somebody without access is shown with the tickets they still have, and nobody can shut themselves out", async () => {
  user.role = "ADMIN";
  const person = { id, name: "Agent B", email: null, role: null, entity: null, active: false, openTickets: 3 };
  api.mockImplementation(async (asked) => ({
    ok: true,
    data: asked === "/api/users" ? [person, { ...person, id: "u", name: "Imane", role: "ADMIN", active: true, openTickets: 0 }] : [],
  }));
  const text = show(await UsersPage());
  expect(text).toContain("No access");
  expect(text).toContain("3 open tickets assigned");
  expect(text).toContain(`/tickets?assignee=${id}`);
  expect(text).toContain("Give access back");
  expect(text).not.toContain("Close access");
});
