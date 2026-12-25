import { useLocale, useTranslations } from "next-intl";
import { PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { Due } from "@/components/ui/due";
import { LinkPending } from "@/components/ui/link-pending";
import { Link } from "@/i18n/navigation";
import type { Ticket } from "@/lib/api";
import { entityName } from "@/lib/entity-name";

/** A few tickets in a flush panel; the page of tickets has the full table. */
export function TicketList({ tickets, withEntity }: { tickets: Ticket[]; withEntity?: boolean }) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  return (
    <ul className="border-t border-line">
      {tickets.map((ticket) => (
        <li key={ticket.number} className="relative flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line px-5 py-3 transition-colors last:border-0 hover:bg-hover">
          <div className="min-w-0 grow basis-72">
            <Link href={`/tickets/${ticket.number}`} prefetch={false} className="font-semibold [overflow-wrap:anywhere] after:absolute after:inset-0 hover:text-accent hover:underline">
              <bdi>{ticket.subject}</bdi>
              <LinkPending />
            </Link>
            <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted">
              <span>{t("title", { number: String(ticket.number) })}</span>
              {withEntity && <span className="min-w-0 wrap-break-word">{entityName(ticket.entity, locale)}</span>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            <Due ticket={ticket} />
          </div>
        </li>
      ))}
    </ul>
  );
}
