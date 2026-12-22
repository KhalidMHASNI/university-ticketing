import type { Locale } from "@/i18n/routing";
import type { Entity } from "./api";

export function entityName(entity: Entity, locale: Locale): string {
  return { fr: entity.nameFr, ar: entity.nameAr, en: entity.nameEn }[locale];
}
