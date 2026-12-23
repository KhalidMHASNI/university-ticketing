import { useLocale, useTranslations } from "next-intl";
import { Notice } from "@/components/ui/notice";
import type { Announcement } from "@/lib/api";

export const tones = { INFO: "info", WARNING: "warning", OUTAGE: "danger" } as const;

/** What an administrator has to tell everyone, above every page. */
export function Announcements({ announcements }: { announcements: Announcement[] }) {
  const t = useTranslations("ui.announcements");
  const locale = useLocale();
  if (announcements.length === 0) return null;
  return (
    <section aria-label={t("label")} className="mb-6 grid gap-2">
      {announcements.map(({ id, level, textFr, textAr, textEn }) => (
        <Notice key={id} tone={tones[level]}>
          <span className="user-text">
            <strong className="font-semibold">{t(level)}</strong> {{ fr: textFr, ar: textAr, en: textEn }[locale]}
          </span>
        </Notice>
      ))}
    </section>
  );
}
