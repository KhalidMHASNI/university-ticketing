import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { FailureMessage } from "@/components/failure-message";
import { PrintButton } from "@/components/print-button";
import { QrCode } from "@/components/qr-code";
import { BrandMark } from "@/components/shell/brand";
import { ButtonLink } from "@/components/ui/button";
import { getTicket } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { env } from "@/lib/env";
import { isTicketNumber } from "@/lib/form";
import { formatDate, formatDay } from "@/lib/format";
import { inLanguage } from "@/lib/languages";
import { receiptOf } from "@/lib/receipt";
import "../../../sheet.css";

type Props = PageProps<"/[locale]/tickets/[number]/receipt">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { number } = await params;
  const t = await getTranslations("receipt");
  // Browsers suggest it as the name of the PDF
  return { title: t("title", { number }) };
}

/** One A4 page for the paper file of an entity, in French and Arabic whatever the language of the reader. Outside the frame of the app. */
export default async function ReceiptPage({ params }: Props) {
  const { number } = await params;
  if (!isTicketNumber(number)) notFound();
  const result = await getTicket(number);
  if (!result.ok) {
    if (result.failure === "notFound") notFound();
    return (
      <main className="px-4">
        <FailureMessage failure={result.failure} />
      </main>
    );
  }
  const ticket = receiptOf(result.data);
  const t = await getTranslations("receipt");
  const printed = new Date().toISOString();
  const address = new URL(`/tickets/${ticket.number}`, env("AUTH_URL")).href;

  const sides = await Promise.all(
    (["fr", "ar"] as const).map(async (locale) => {
      const t = await getTranslations({ locale });
      const rows: [string, string][] = [
        [t("tickets.entity"), entityName(ticket.entity, locale)],
        [t("tickets.requester"), ticket.requester.name],
        [t("serviceChoice.service"), ticket.service ? inLanguage(ticket.service, "name", locale) : t("serviceChoice.other")],
        [t("tickets.category"), t(`categories.${ticket.category}`)],
        [t("tickets.priority"), t(`priorities.${ticket.priority}`)],
        [t("tickets.status"), t(`statuses.${ticket.status}`)],
        [t("receipt.opened"), formatDate(ticket.createdAt, locale)],
        [t("ticketList.due"), formatDate(ticket.dueAt, locale)],
      ];
      if (ticket.neededOn) rows.push([t("needed.on"), formatDay(ticket.neededOn, locale)]);
      if (ticket.resolvedAt) rows.push([t("receipt.resolved"), formatDate(ticket.resolvedAt, locale)]);
      return { t, language: { lang: locale, dir: locale === "ar" ? "rtl" : "ltr" }, rows, printed: formatDate(printed, locale) };
    }),
  );

  return (
    <>
      <header className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 py-4 print:hidden">
        <ButtonLink href={`/tickets/${ticket.number}`} variant="quiet" icon="back">
          {t("back")}
        </ButtonLink>
        <PrintButton label={t("print")} />
        <p className="hidden text-sm text-muted noscript:block">{t("printYourself")}</p>
      </header>

      {/* French on the left and Arabic on the right, in every language */}
      <main dir="ltr" lang="fr" className="sheet scheme-light mx-auto max-w-[210mm] bg-surface p-5 text-ink shadow-panel sm:p-[14mm] print:p-0 print:shadow-none">
        <div className="relative border-b-2 border-ink pb-4">
          <h1 className="grid grid-cols-2 gap-6 text-lg sm:gap-32 sm:text-xl print:gap-32">
            {sides.map(({ t, language }) => (
              <span key={language.lang} {...language}>
                <span className="mb-4 flex items-center gap-2">
                  <BrandMark className="size-7" />
                  {t("app.name")}
                </span>
                <span className="block text-sm font-normal text-muted">{t("receipt.unit")}</span>
                {t("receipt.title", { number: String(ticket.number) })}
              </span>
            ))}
          </h1>
          {/* Between the two languages. Without one of its own in the address, each reader gets theirs. Not on a phone, which would have to read its own screen */}
          <QrCode text={address} label={t("code")} className="absolute inset-x-0 top-0 mx-auto hidden size-24 sm:block print:block" />
        </div>

        <dl className="grid grid-cols-2 gap-x-6">
          {sides[0]!.rows.map((_, index) =>
            sides.map(({ language, rows }) => (
              <div key={`${index} ${language.lang}`} {...language} className="min-w-0 border-b border-line py-1.5 [overflow-wrap:anywhere] print:py-1">
                <dt className="text-xs text-muted">{rows[index]![0]}</dt>
                <dd className="font-medium">
                  <bdi>{rows[index]![1]}</bdi>
                </dd>
              </div>
            )),
          )}
        </dl>

        {([["tickets.subject", ticket.subject, "font-semibold"], ["receipt.description", ticket.description, "print:line-clamp-6"]] as const).map(([label, text, look]) => (
          <section key={label} className="mt-4">
            <h2 className="flex justify-between gap-6 text-xs font-normal text-muted">
              {sides.map(({ t, language }) => (
                <span key={language.lang} {...language}>
                  {t(label)}
                </span>
              ))}
            </h2>
            {/* In the language it was written in */}
            <p className={`user-text mt-1 ${look}`}>{text}</p>
          </section>
        ))}

        <section className="mt-6 grid grid-cols-2 gap-x-6 break-inside-avoid">
          {sides.map(({ t, language }) => (
            <h2 key={language.lang} {...language} className="text-sm">
              {t("receipt.signature")}
            </h2>
          ))}
          <div className="col-span-2 mt-2 h-28 rounded-sm border border-ink" />
        </section>

        <footer className="mt-4 grid grid-cols-2 gap-6 text-xs text-muted">
          {sides.map(({ t, language, printed }) => (
            <div key={language.lang} {...language}>
              <p>{t("receipt.printed", { when: printed })}</p>
              <p className="hidden sm:block print:block">{t("receipt.scan")}</p>
            </div>
          ))}
        </footer>
      </main>
    </>
  );
}
