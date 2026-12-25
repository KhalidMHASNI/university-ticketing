import type { Article, Category } from "./api";
import { categoryValues } from "./api-schema";
import { fold, keywords } from "./text-search";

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
 * Published articles, for a question in any language, the best first: those with all its words. With `some`, for a
 * sentence nobody wrote as a search, a word in a title is enough, or two of them anywhere. A word in a title says more
 * than any number in the text. An admin gets drafts from the API too, but here everybody
 * reads the same.
 */
export function searchArticles(articles: Article[], query = "", some = false): Article[] {
  const words = keywords(query).filter((word) => !some || word.length > 2);
  return articles
    .filter(({ published }) => published)
    .map((article) => {
      const titles = fold([article.titleFr, article.titleAr, article.titleEn].join("\n"));
      const bodies = fold([article.bodyFr, article.bodyAr, article.bodyEn].join("\n"));
      const inTitle = words.filter((word) => titles.includes(word)).length;
      const found = words.filter((word) => titles.includes(word) || bodies.includes(word)).length;
      return { article, fits: some ? inTitle > 0 || found > 1 : found === words.length, score: inTitle * (words.length + 1) + found };
    })
    .filter(({ fits }) => fits)
    .sort((a, b) => b.score - a.score)
    .map(({ article }) => article);
}
