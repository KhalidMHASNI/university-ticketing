import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Progress } from "@/components/ui/due";
import { formatNumber } from "@/lib/format";

/** One bar per row, as long as its share of the whole. The value is written, so it needs no table beside it; so is the one before. */
export function BarList({ items }: { items: { key: string; label: ReactNode; count: number; previous?: number; share: number; className?: string }[] }) {
  const locale = useLocale();
  const t = useTranslations("statistics");
  return (
    <ul className="grid gap-4">
      {items.map(({ key, label, count, previous, share, className }) => (
        <li key={key} className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-4">
            <span className="min-w-0 wrap-break-word">{label}</span>
            {/* Boxes of their own: side by side in one line of Arabic, the two numbers read as one */}
            <span className="flex shrink-0 items-baseline gap-3">
              {previous !== undefined && <span className="text-sm text-muted">{t("beforeCount", { n: formatNumber(previous, locale) })}</span>}
              <span className="font-semibold">{formatNumber(count, locale)}</span>
            </span>
          </div>
          <Progress value={share} className={className} />
        </li>
      ))}
    </ul>
  );
}
