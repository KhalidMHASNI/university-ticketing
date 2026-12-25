import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { api, type TicketDetail } from "@/lib/api";
import { env } from "@/lib/env";
import { isTicketNumber } from "@/lib/form";
import { allDayEvent } from "@/lib/ics";
import { inLanguage } from "@/lib/languages";

// Under /tickets and not under /api, so that proxy.ts refreshes an expired access token first

/** The day for which a ticket is needed, for the calendar of whoever asks. Without the subject: calendars are shared. */
export async function GET(_request: Request, { params }: RouteContext<"/[locale]/tickets/[number]/calendar">) {
  const { locale: requested, number } = await params;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  if (!isTicketNumber(number)) return redirect({ href: "/tickets", locale });
  const ticket = await api<TicketDetail>(`/api/tickets/${number}`);
  // The ticket says itself what is wrong, or that no day is asked for any more
  if (!ticket.ok || !ticket.data.neededOn) return redirect({ href: `/tickets/${number}`, locale });

  const t = await getTranslations({ locale });
  const { version, neededOn, service, category } = ticket.data;
  const { origin, host } = new URL(env("AUTH_URL"));
  const file = allDayEvent({
    uid: `ticket-${number}@${host}`,
    sequence: version,
    day: neededOn,
    summary: t("agenda.event", { number, name: service ? inLanguage(service, "name", locale) : t(`categories.${category}`) }),
    url: `${origin}/${locale}/tickets/${number}`,
  });
  return new Response(file, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="ticket-${number}.ics"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
