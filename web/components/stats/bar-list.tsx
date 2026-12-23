import { useLocale } from "next-intl";
import type { ReactNode } from "react";
import { Progress } from "@/components/ui/due";
import { formatNumber } from "@/lib/format";

/** One bar per row, as long as its share of the whole. The value is written, so it needs no table beside it. */
export function BarList({ items }: { items: { key: string; label: ReactNode; count: number; share: number; className?: string }[] }) {
  const locale = useLocale();
  return (
    <ul className="grid gap-4">
      {items.map(({ key, label, count, share, className }) => (
        <li key={key} className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-4">
            <span className="min-w-0 wrap-break-word">{label}</span>
            <span className="font-semibold">{formatNumber(count, locale)}</span>
          </div>
          <Progress value={share} className={className} />
        </li>
      ))}
    </ul>
  );
}
