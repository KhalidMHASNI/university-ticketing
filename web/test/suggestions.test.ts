import { NextRequest } from "next/server";
import { expect, test, vi } from "vitest";
import type { Article } from "@/lib/api";
import { searchArticles } from "@/lib/help-query";
import { GET } from "@/app/[locale]/(app)/tickets/new/suggestions/route";

const api = vi.hoisted(() => vi.fn<(path: string) => Promise<unknown>>());
vi.mock("@/lib/api", () => ({ api }));

const article = (id: string, titleFr: string, published = true): Article => ({ id, category: "OTHER", titleFr, titleAr: `${id} ar`, titleEn: `${id} en`, bodyFr: "f", bodyAr: "a", bodyEn: "e", published, version: 1 });

test("articles are found by the telling words of the subject, the best fit first", async () => {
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

test("the help centre understands how people write", () => {
  const printer = { ...article("printer", "L’imprimante ne fonctionne pas"), titleAr: "الطابعة لا تعمل" };
  const wifi = { ...article("wifi", "Se connecter au Wi-Fi du campus"), titleAr: "الاتصال بالشبكة اللاسلكية" };
  const mail = { ...article("mail", "Reconnaître un courriel suspect"), bodyFr: "Le wifi et l’imprimante ne demandent jamais un mot de passe" };
  const find = (query: string, some?: boolean) => searchArticles([mail, printer, wifi], query, some).map(({ id }) => id);

  for (const query of ["wifi", "Wi-Fi", "WI‑FI", "wifi ne marche pas", "le wi-fi ?"]) expect(find(query), query).toEqual(["wifi", "mail"]);
  for (const query of ["طابعتي معطلة", "الطابعه", "طابعة"]) expect(find(query, true), query).toEqual(["printer"]);
  expect(find("طابعتي")).toEqual(["printer"]);
  // All the words in the help centre, one telling word for a suggestion
  expect(find("imprimante campus")).toEqual([]);
  expect(find("imprimante campus", true)).toEqual(["printer", "wifi"]);
  // Nothing but empty words still searches, and no words finds everything
  expect(find("ne fonctionne pas")).toEqual(["printer"]);
  expect(find("ne fonctionne pas", true)).toEqual(["printer"]);
  expect(find("")).toHaveLength(3);
  expect(find("pc", true)).toEqual([]);
});
