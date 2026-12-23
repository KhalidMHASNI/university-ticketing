import type { Locale } from "@/i18n/routing";
import type { Service } from "./api";
import { inLanguage } from "./languages";

/** What the address says for a ticket without a service: ?service=none */
export const NO_SERVICE = "none";

/** A service in the language of the page. */
export function localService(service: Service, locale: Locale) {
  const { id, icon, category, priority } = service;
  return {
    id,
    icon,
    category,
    priority,
    name: inLanguage(service, "name", locale),
    description: inLanguage(service, "description", locale),
    // One point per line
    hint: inLanguage(service, "hint", locale)
      .split(/\r?\n/)
      .filter((line) => line.trim()),
  };
}

export type LocalService = ReturnType<typeof localService>;
