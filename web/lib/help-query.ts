import type { Category } from "./api";
import { categoryValues } from "./api-schema";

export interface HelpQuery {
  q?: string;
  category?: Category;
}

/** The longest search that the API takes. */
export const SEARCH_LENGTH = 100;

/** Reads the address of the help centre. Null when it makes no sense. */
export function parseHelpQuery(params: Record<string, string | string[] | undefined>): HelpQuery | null {
  // The search form sends empty values too
  const { q = "", category = "" } = params;
  if (typeof q !== "string" || (category !== "" && !categoryValues.includes(category as Category))) return null;
  return { q: q.trim().slice(0, SEARCH_LENGTH) || undefined, category: (category as Category) || undefined };
}

/** For the address of the page and for the API, which use the same names. */
export function helpSearch({ q, category }: HelpQuery): string {
  const params = new URLSearchParams({ ...(q && { q }), ...(category && { category }) });
  return params.size > 0 ? `?${params}` : "";
}
