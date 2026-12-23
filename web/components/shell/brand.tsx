import { useTranslations } from "next-intl";

/** Many lines that become one: the entities, and the unit. The same drawing as app/icon.svg. */
export function BrandMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={`shrink-0 rtl:-scale-x-100 ${className}`} fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h5l6 6.5M3 22h5l6-6.5M3 14h9" stroke="currentColor" opacity="0.55" />
      <path d="M17 14h8" className="stroke-accent" />
      <circle cx="15.5" cy="14" r="3.2" className="fill-accent" />
    </svg>
  );
}

export function Brand({ className = "" }: { className?: string }) {
  const t = useTranslations("app");
  return (
    <span className={`flex items-center gap-2.5 font-semibold [font-stretch:114%] ${className}`}>
      <BrandMark />
      <span className="truncate">{t("name")}</span>
    </span>
  );
}
