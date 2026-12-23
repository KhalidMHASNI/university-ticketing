import { useLocale, useTranslations } from "next-intl";
import type { Announcement } from "@/lib/api";
import { formatDate } from "@/lib/format";

export function Period({ startsAt, endsAt }: Pick<Announcement, "startsAt" | "endsAt">) {
  const t = useTranslations("announcements");
  const locale = useLocale();
  const from = formatDate(startsAt, locale);
  // A browser and the server may write a date with other punctuation
  return (
    <span suppressHydrationWarning>
      {endsAt ? t("fromTo", { from, to: formatDate(endsAt, locale) }) : t("openEnded", { from })}
    </span>
  );
}
