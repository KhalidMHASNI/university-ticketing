import { NextRequest } from "next/server";
import { expect, test, vi } from "vitest";
import { GET } from "@/app/[locale]/(app)/tickets/new/suggestions/route";

const api = vi.hoisted(() => vi.fn<(path: string) => Promise<unknown>>());
vi.mock("@/lib/api", () => ({ api }));

const article = (id: string, published = true) => ({ id, category: "OTHER", titleFr: `${id} fr`, titleAr: `${id} ar`, titleEn: `${id} en`, bodyFr: "f", bodyAr: "a", bodyEn: "e", published });

test("articles are found by the longest words, the best fit first", async () => {
  const found: Record<string, unknown> = {
    imprimante: { ok: true, data: [article("printer"), article("draft", false)] },
    bibliothèque: { ok: true, data: [article("library"), article("printer")] },
  };
  api.mockImplementation(async (path) => found[decodeURIComponent(path.split("q=")[1]!)]);
  const ask = async (q: string) => {
    const response = await GET(new NextRequest(`http://localhost/ar/tickets/new/suggestions?${new URLSearchParams({ q })}`), { params: Promise.resolve({ locale: "ar" }) });
    return response.json();
  };
  expect(await ask("L'imprimante de la bibliothèque est en panne")).toEqual([
    { id: "printer", title: "printer ar", text: "a" },
    { id: "library", title: "library ar", text: "a" },
  ]);
  expect(api).toHaveBeenCalledTimes(2);
  expect(await ask("a b")).toEqual([]);
  expect(api).toHaveBeenCalledTimes(2);
  api.mockResolvedValue({ ok: false, failure: "unavailable" });
  expect(await ask("VPN")).toEqual([]);
});
