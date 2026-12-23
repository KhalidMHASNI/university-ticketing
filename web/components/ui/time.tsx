import { useLocale } from "next-intl";
import { formatDate, formatRelative } from "@/lib/format";

/** "3 hours ago", with the exact time when the pointer rests on it, or after it with `exact`. */
export function Time({ value, exact }: { value: string; exact?: boolean }) {
  const locale = useLocale();
  const date = formatDate(value, locale);
  return (
    // The browser may count a minute more than the server did
    <time dateTime={value} title={date} suppressHydrationWarning>
      {formatRelative(value, locale)}
      {exact && <span className="text-muted">{` (${date})`}</span>}
    </time>
  );
}
