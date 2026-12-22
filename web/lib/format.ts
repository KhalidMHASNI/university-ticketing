import type { Locale } from "@/i18n/routing";

// Morocco writes 0-9 and has its own month names in Arabic; "ar" alone leaves both to the ICU version of the server
const regions = { fr: "fr-FR", ar: "ar-MA-u-nu-latn", en: "en-GB" };

export function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(regions[locale], {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Casablanca",
  }).format(new Date(iso));
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(regions[locale]).format(value);
}

/** For user text inside a translated sentence: does what <bdi> does, where no element can be used. */
export function isolate(text: string): string {
  return `\u2068${text}\u2069`;
}
