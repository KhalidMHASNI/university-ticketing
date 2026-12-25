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
  const subject = request.nextUrl.searchParams.get("q")?.slice(0, 150) ?? "";
  // Searched here as in the help centre. The API's own search would also use up the limit that uploads share.
  const result = /[\p{L}\p{N}]{3}/u.test(subject) && (await api<Article[]>("/api/articles"));

  const suggestions = (result && result.ok ? searchArticles(result.data, subject, true) : [])
    .slice(0, 3)
    .map((article): Suggestion => ({
      id: article.id,
      title: inLanguage(article, "title", locale),
      body: inLanguage(article, "body", locale),
    }));
  return Response.json(suggestions, { headers: { "Cache-Control": "private, no-store" } });
}
