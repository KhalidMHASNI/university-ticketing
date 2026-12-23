import { useTranslations } from "next-intl";
import { STAR } from "@/lib/zellige";

/** The star between the tiles, with a lit heart: the unit, with the entities around it. The same drawing as app/icon.svg. */
export function BrandMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={`shrink-0 ${className}`} aria-hidden="true">
      <path d={`M24 0${STAR}`} className="fill-accent" />
      <path d="M24 7l5 5h7v7l5 5-5 5v7h-7l-5 5-5-5h-7v-7l-5-5 5-5v-7h7z" className="fill-none stroke-on-accent" strokeWidth="2.5" />
      <path d="M24 14l2.9 2.9h4.2v4.2L34 24l-2.9 2.9v4.2h-4.2L24 34l-2.9-2.9h-4.2v-4.2L14 24l2.9-2.9v-4.2h4.2z" className="fill-tile-saffron" />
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
