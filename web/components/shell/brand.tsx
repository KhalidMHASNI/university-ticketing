import { useTranslations } from "next-intl";
import { Star } from "@/components/ui/star";

/** A star of four tiles, the last one just moving into its place. */
export function BrandMark({ className = "size-8" }: { className?: string }) {
  return <Star spark className={`mark text-accent ${className}`} />;
}

export function Brand({ className = "" }: { className?: string }) {
  const t = useTranslations("app");
  return (
    <span className={`flex items-center gap-2.5 font-display text-xl font-bold ${className}`}>
      <BrandMark />
      <span className="truncate">{t("name")}</span>
    </span>
  );
}
