import { NextRequest } from "next/server";
import { expect, test, vi } from "vitest";
import { GET } from "@/app/[locale]/(app)/tickets/new/suggestions/route";

const api = vi.hoisted(() => vi.fn<(path: string) => Promise<unknown>>());
vi.mock("@/lib/api", () => ({ api }));

const article = (id: string, titleFr: string, published = true) => ({ id, category: "OTHER", titleFr, titleAr: `${id} ar`, titleEn: `${id} en`, bodyFr: "f", bodyAr: "a", bodyEn: "e", published });

test("articles are found by the longest words of the subject, the best fit first", async () => {
  const data = [article("library", "Horaires de la bibliothèque"), article("printer", "L’imprimante de la bibliothèque"), article("draft", "Imprimante", false), article("vpn", "Le VPN")];
  api.mockResolvedValue({ ok: true, data });
  const ask = async (q: string) => {
    const response = await GET(new NextRequest(`http://localhost/ar/tickets/new/suggestions?${new URLSearchParams({ q })}`), { params: Promise.resolve({ locale: "ar" }) });
    return response.json();
  };
  expect(await ask("l'imprimante de la bibliotheque est en panne")).toEqual([
    { id: "printer", title: "printer ar", body: "a" },
    { id: "library", title: "library ar", body: "a" },
  ]);
  expect(await ask("vpn")).toHaveLength(1);
  expect(api).toHaveBeenCalledTimes(2);
  expect(await ask("a b")).toEqual([]);
  expect(api).toHaveBeenCalledTimes(2);
  api.mockResolvedValue({ ok: false, failure: "unavailable" });
  expect(await ask("vpn")).toEqual([]);
});
