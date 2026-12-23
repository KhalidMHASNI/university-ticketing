import { hasLocale } from "next-intl";
import type { NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { api, type Article } from "@/lib/api";
import { searchArticles } from "@/lib/help-query";
import { inLanguage } from "@/lib/languages";

export interface Suggestion {
  id: string;
  title: string;
  body: string;
}

/** Help articles that fit the subject of a ticket being written, the best ones first. */
export async function GET(request: NextRequest, { params }: RouteContext<"/[locale]/tickets/new/suggestions">) {
  const { locale: requested } = await params;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  // No article contains a whole sentence, so its longest words are looked for
  const subject = request.nextUrl.searchParams.get("q")?.slice(0, 150) ?? "";
  const words = [...new Set(subject.match(/[\p{L}\p{M}\p{N}]{3,}/gu))].sort((a, b) => b.length - a.length).slice(0, 3);
  // Searched here as in the help centre. The API's own search would also use up the limit that uploads share.
  const result = words.length > 0 && (await api<Article[]>("/api/articles"));

  const hits = new Map<Article, number>();
  if (result && result.ok) {
    for (const word of words) {
      for (const article of searchArticles(result.data, word)) hits.set(article, (hits.get(article) ?? 0) + 1);
    }
  }
  const suggestions = [...hits.keys()]
    .sort((a, b) => hits.get(b)! - hits.get(a)!)
    .slice(0, 3)
    .map((article): Suggestion => ({
      id: article.id,
      title: inLanguage(article, "title", locale),
      body: inLanguage(article, "body", locale),
    }));
  return Response.json(suggestions, { headers: { "Cache-Control": "private, no-store" } });
}
