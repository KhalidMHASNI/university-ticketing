import type { NextRequest } from "next/server";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-schema";

type Article = components["schemas"]["Article"];

export interface Suggestion {
  id: string;
  title: string;
  text: string;
}

/** Help articles that fit the subject of a ticket being written, the best ones first. */
export async function GET(request: NextRequest, { params }: RouteContext<"/[locale]/tickets/new/suggestions">) {
  const { locale } = await params;
  // The API looks for a text as it is, and no article contains a whole sentence: its longest words are looked for.
  // Only two, because searches and uploads share one limit per user
  const subject = request.nextUrl.searchParams.get("q")?.slice(0, 150).toLowerCase().normalize("NFC") ?? "";
  const words = [...new Set(subject.match(/[\p{L}\p{N}]{3,}/gu))].sort((a, b) => b.length - a.length).slice(0, 2);
  const results = await Promise.all(words.map((word) => api<Article[]>(`/api/articles?q=${encodeURIComponent(word)}`)));

  const hits = new Map<string, { article: Article; count: number }>();
  for (const article of results.flatMap((result) => (result.ok ? result.data : []))) {
    // An administrator also gets the drafts
    if (article.published) hits.set(article.id, { article, count: (hits.get(article.id)?.count ?? 0) + 1 });
  }
  const suggestions = [...hits.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map(({ article }): Suggestion => {
      const { id, titleFr, titleAr, titleEn, bodyFr, bodyAr, bodyEn } = article;
      const [title, text] = { fr: [titleFr, bodyFr], ar: [titleAr, bodyAr], en: [titleEn, bodyEn] }[locale as Locale] as [string, string];
      return { id, title, text };
    });
  return Response.json(suggestions, { headers: { "Cache-Control": "private, no-store" } });
}
