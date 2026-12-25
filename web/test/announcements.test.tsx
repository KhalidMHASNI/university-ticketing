import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import { reportProblem } from "@/app/[locale]/(app)/tickets/actions";
import { Announcements } from "@/components/shell/announcements";
import type { Announcement } from "@/lib/api";
import { emptyForm } from "@/lib/form";
import messages from "@/messages/en.json";

const { api, redirect } = vi.hoisted(() => ({ api: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "ar", getTranslations: async () => (key: string) => key }));
vi.mock("@/i18n/navigation", () => ({ redirect, usePathname: () => "/home", Link: ({ href, children }: { href: string; children: string }) => <a href={href}>{children}</a> }));

const id = "10000000-0000-4000-8000-000000000001";
const outage = { id, level: "OUTAGE", textFr: "f", textAr: "a", textEn: "e", startsAt: "", endsAt: null, mainNumber: null, version: 1, canReport: false, ticketNumber: null } as const;
const show = (fields: Partial<Announcement>) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Announcements announcements={[{ ...outage, ...fields }]} />
    </NextIntlClientProvider>,
  );

afterEach(() => vi.resetAllMocks());

test("an announcement offers a ticket, or the one that is there already", () => {
  expect(show({})).not.toMatch(/<button|<a /);
  expect(show({ canReport: true })).toContain(messages.ui.announcements.same);
  const mine = show({ ticketNumber: 12 });
  expect(mine).toContain('href="/tickets/12"');
  expect(mine).not.toContain("<button");
  expect(show({ mainNumber: 7 })).toContain("Main ticket no. 7");
});

test("the click opens the ticket in the language of the page, or says that the problem is over", async () => {
  api.mockResolvedValue({ ok: true, data: { number: 12 } });
  await reportProblem(id, emptyForm);
  expect(api).toHaveBeenCalledWith(`/api/announcements/${id}/tickets`, { method: "POST", body: { language: "AR" } });
  expect(redirect).toHaveBeenCalledWith({ href: "/tickets/12", locale: "ar" });
  api.mockResolvedValue({ ok: false, failure: "conflict" });
  expect(await reportProblem(id, emptyForm)).toMatchObject({ failure: "conflict", message: "over" });
  api.mockResolvedValue({ ok: false, failure: "unavailable" });
  expect((await reportProblem(id, emptyForm)).message).toBeUndefined();
});
