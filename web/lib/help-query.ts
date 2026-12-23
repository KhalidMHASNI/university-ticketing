import type { Article, Category } from "./api";
import { categoryValues } from "./api-schema";
import { fold, matches } from "./text-search";

export interface HelpQuery {
  q?: string;
  category?: Category;
}

export const SEARCH_LENGTH = 100;

/** Reads the address of the help centre. Null when it makes no sense. */
export function parseHelpQuery(params: Record<string, string | string[] | undefined>): HelpQuery | null {
  // The search form sends empty values too
  const { q = "", category = "" } = params;
  if (typeof q !== "string" || (category !== "" && !categoryValues.includes(category as Category))) return null;
  return { q: q.trim().slice(0, SEARCH_LENGTH) || undefined, category: (category as Category) || undefined };
}

export function helpSearch({ q, category }: HelpQuery): string {
  const params = new URLSearchParams({ ...(q && { q }), ...(category && { category }) });
  return params.size > 0 ? `?${params}` : "";
}

/**
 * Published articles with these words in a title or a text of any language. An admin gets drafts from the API too, but
 * here everybody reads the same. Not the search of the API: that one wants every accent and the right apostrophe.
 */
export function searchArticles(articles: Article[], query = ""): Article[] {
  return articles.filter(
    ({ published, titleFr, titleAr, titleEn, bodyFr, bodyAr, bodyEn }) =>
      published && matches(fold([titleFr, titleAr, titleEn, bodyFr, bodyAr, bodyEn].join("\n")), query),
  );
}
