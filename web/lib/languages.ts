import type { Locale } from "@/i18n/routing";

/** The end of the name of a field that exists in three languages: titleFr, titleAr, titleEn. */
export const suffixes = { fr: "Fr", ar: "Ar", en: "En" } as const satisfies Record<Locale, string>;

export function inLanguage<Field extends string>(
  item: Record<`${Field}${(typeof suffixes)[Locale]}`, string>,
  field: Field,
  locale: Locale,
): string {
  return item[`${field}${suffixes[locale]}`];
}
