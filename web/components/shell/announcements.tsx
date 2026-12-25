import { useLocale, useTranslations } from "next-intl";
import { reportProblem } from "@/app/[locale]/(app)/tickets/actions";
import { ActionForm, SubmitButton } from "@/components/form";
import { Notice } from "@/components/ui/notice";
import { Link } from "@/i18n/navigation";
import type { Announcement } from "@/lib/api";

export const tones = { INFO: "info", WARNING: "warning", OUTAGE: "danger" } as const;

/** What an administrator has to tell everyone, above every page. */
export function Announcements({ announcements }: { announcements: Announcement[] }) {
  const t = useTranslations("ui.announcements");
  const locale = useLocale();
  if (announcements.length === 0) return null;
  return (
    <section aria-label={t("label")} className="mb-6 grid gap-2">
      {announcements.map(({ id, level, textFr, textAr, textEn, canReport, ticketNumber, mainNumber }) => {
        const number = ticketNumber ?? mainNumber;
        return (
          <Notice key={id} tone={tones[level]}>
            <span className="user-text">
              <strong className="font-semibold">{t(level)}</strong> {{ fr: textFr, ar: textAr, en: textEn }[locale]}
            </span>
            {number === null ? (
              <ActionForm action={reportProblem.bind(null, id)} active={canReport} className="mt-2">
                <SubmitButton className="button-secondary">{t("same")}</SubmitButton>
              </ActionForm>
            ) : (
              <Link href={`/tickets/${number}`} className="mt-1 block w-fit font-semibold underline">
                {t(ticketNumber === null ? "main" : "yours", { number: String(number) })}
              </Link>
            )}
          </Notice>
        );
      })}
    </section>
  );
}
