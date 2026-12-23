import { createTranslator, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";
import ReportPage from "@/app/[locale]/(print)/stats/report/page";
import type { Stats } from "@/lib/stats";
import en from "@/messages/en.json";

const { api, me } = vi.hoisted(() => ({ api: vi.fn(), me: { role: "AGENT" } }));
vi.mock("@/lib/api", () => ({ api, getMe: async () => ({ ok: true, data: me }) }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async (namespace?: "report") => createTranslator({ locale: "en", messages: en, namespace }),
}));

const day = (n: number) => `2026-08-${String(n).padStart(2, "0")}`;
const stats: Stats = {
  open: 5, unassigned: 2, waiting: 1, overdue: 3, created: 4, resolved: 0,
  averageResolutionHours: null, resolvedInTimePercent: null, averageRating: null,
  byStatus: [], byPriority: [],
  byCategory: [{ key: "NETWORK", count: 1 }, { key: "HARDWARE", count: 3 }],
  byEntity: [{ entity: { id: "e", nameFr: "f", nameAr: "a", nameEn: "Institution A" }, count: 4 }],
  perDay: Array.from({ length: 30 }, (_, index) => ({ date: day(index + 1), created: index === 29 ? 4 : 0, resolved: 0 })),
};

beforeEach(() => {
  me.role = "AGENT";
  api.mockReset().mockResolvedValue({ ok: true, data: stats });
});

async function render(days?: string) {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={en}>
      {await ReportPage({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({ days }) })}
    </NextIntlClientProvider>,
  );
  // The rows of the tables as text
  const rows = [...html.matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map(([, row]) => [...row!.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(([, cell]) => cell!.replace(/<[^>]+>/g, "")));
  return { html, rows };
}

test("the report has the figures, the highest first, with shares and weeks", async () => {
  const { rows } = await render("30");
  expect(api).toHaveBeenCalledWith("/api/stats?days=30");
  expect(rows).toContainEqual([en.statistics.created.label, "4"]);
  // Nothing resolved is not "0%" in time
  expect(rows).toContainEqual([en.statistics.inTime.label, "–"]);
  const [first, second] = [en.categories.HARDWARE, en.categories.NETWORK].map((name) => rows.findIndex(([cell]) => cell === name));
  expect(first).toBeLessThan(second!);
  expect(rows[first!]).toEqual([en.categories.HARDWARE, "3", "75%"]);
  expect(rows).toContainEqual(["Institution A", "4", "100%"]);
  // 30 days: four weeks, the first with the two days left over
  const weeks = rows.slice(rows.findIndex(([cell]) => cell === en.statistics.flow.week) + 1);
  expect(weeks).toHaveLength(4);
  expect(weeks.at(-1)!.slice(1)).toEqual(["4", "0"]);
});

test("a quiet period makes no false claims", async () => {
  api.mockResolvedValue({ ok: true, data: { ...stats, created: 0, byEntity: [], byCategory: [{ key: "OTHER", count: 0 }] } });
  const { html, rows } = await render();
  expect(html).toContain(en.statistics.noneCreated);
  expect(rows).toContainEqual([en.categories.OTHER, "0", "0%"]);
  expect(html).not.toContain("NaN");
});

test("only the unit gets it, and only for the periods there are", async () => {
  await expect(render("31")).rejects.toThrow("not found");
  me.role = "REQUESTER";
  await expect(render("30")).rejects.toThrow("not found");
  expect(api).not.toHaveBeenCalled();
});
