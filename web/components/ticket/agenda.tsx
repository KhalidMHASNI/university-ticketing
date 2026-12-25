import { useLocale, useTranslations } from "next-intl";
import { Badge, PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { Due } from "@/components/ui/due";
import { LinkPending } from "@/components/ui/link-pending";
import { Panel } from "@/components/ui/panel";
import { Link } from "@/i18n/navigation";
import type { AgendaDay, AgendaWeek } from "@/lib/agenda";
import { entityName } from "@/lib/entity-name";
import { formatDay, formatDays } from "@/lib/format";
import { inLanguage } from "@/lib/languages";
import { ticketHref, type TicketQuery } from "@/lib/ticket-query";

/** What is needed in the next weeks, by day. Days without a ticket are left out, unless they are off. */
export function Agenda({ weeks, query, isRequester }: { weeks: AgendaWeek[]; query: TicketQuery; isRequester: boolean }) {
  const t = useTranslations("agenda");
  const locale = useLocale();
  // To go from one ticket to the next one, as in the list
  const numbers = weeks.flatMap(({ days }) => days.flatMap(({ tickets }) => tickets.map(({ number }) => number)));
  const hrefOf = (number: number) => ticketHref(number, query, numbers.slice(numbers.indexOf(number) + 1).slice(0, 19));
  return (
    <div className="grid gap-4">
      {weeks.map(({ from, to, periods, days }) => (
        <Panel key={from} title={formatDays(from, to, locale)}>
          {periods.map((period) => (
            <p key={period.startsOn} className="mb-3 text-sm text-muted">
              {t(period.schedule.length > 0 ? "otherHours" : "closure", { name: inLanguage(period, "name", locale), when: formatDays(period.startsOn, period.endsOn, locale) })}
            </p>
          ))}
          {days.length === 0 ? (
            <p className="text-sm text-muted">{t("nothing")}</p>
          ) : (
            <ol className="grid gap-5">
              {days.map((day) => (
                <li key={day.date}>
                  <Day day={day} hrefOf={hrefOf} isRequester={isRequester} />
                </li>
              ))}
            </ol>
          )}
        </Panel>
      ))}
    </div>
  );
}

function Day({ day: { date, state, hours, because, tickets }, hrefOf, isRequester }: { day: AgendaDay; hrefOf: (number: number) => string; isRequester: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <>
      <h3 className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
        <time dateTime={date}>{formatDay(date, locale)}</time>
        {state === "off" && because && <Badge>{t("agenda.off", { name: inLanguage(because, "name", locale) })}</Badge>}
        {state !== "off" && hours.length === 0 && <Badge>{t("calendar.states.closed")}</Badge>}
      </h3>
      {tickets.length > 0 && (
        <ul className="mt-1 divide-y divide-line">
          {tickets.map((ticket) => (
            <li key={ticket.number} className="grid gap-x-6 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <Link href={hrefOf(ticket.number)} prefetch={false} className="font-semibold hover:text-accent hover:underline">
                  <bdi>{ticket.subject}</bdi>
                  <LinkPending />
                </Link>
                <p className="text-sm text-muted">
                  <span className="me-3">{t("ticketList.number", { number: String(ticket.number) })}</span>{" "}
                  <span>{isRequester ? t(`categories.${ticket.category}`) : <bdi>{entityName(ticket.entity, locale)}</bdi>}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <StatusBadge status={ticket.status} />
                <PriorityBadge priority={ticket.priority} />
                <Due ticket={ticket} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
