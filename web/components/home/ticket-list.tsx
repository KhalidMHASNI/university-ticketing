import { useLocale, useTranslations } from "next-intl";
import { ViewTransition } from "react";
import { Avatar } from "@/components/ui/avatar";
import { PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { Due } from "@/components/ui/due";
import { LinkPending } from "@/components/ui/link-pending";
import { Cell, Row, Table } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import type { Ticket } from "@/lib/api";
import { entityName } from "@/lib/entity-name";

/** A few tickets in a flush panel; the page of tickets has filters and more columns. */
export function TicketList({ tickets, forStaff }: { tickets: Ticket[]; forStaff?: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <Table
      columns={[
        { label: t("tickets.subject") },
        { label: t("tickets.status"), className: "w-52" },
        { label: t("ticketList.due"), className: "w-48" },
        ...(forStaff ? [{ label: t("tickets.assignee"), className: "w-18", hidden: true }] : []),
      ]}
    >
      {tickets.map((ticket) => (
        <Row key={ticket.number}>
          <Cell wide>
            <Link href={`/tickets/${ticket.number}`} prefetch={false} className="font-semibold hover:text-accent hover:underline">
              <ViewTransition name={`ticket-${ticket.number}`} share="subject" default="none">
                <bdi className="inline-block">{ticket.subject}</bdi>
              </ViewTransition>
              <LinkPending />
            </Link>
            <p className="mt-0.5 text-sm text-muted">
              <span className="me-3">{t("ticketList.number", { number: String(ticket.number) })}</span> {forStaff && <bdi className="me-3">{entityName(ticket.entity, locale)}</bdi>}{" "}
              {forStaff && (ticket.priority === "HIGH" || ticket.priority === "URGENT") && <PriorityBadge priority={ticket.priority} />}
            </p>
          </Cell>
          <Cell>
            <StatusBadge status={ticket.status} />
          </Cell>
          <Cell>
            <Due ticket={ticket} />
          </Cell>
          {forStaff && (
            <Cell>
              {ticket.assignee && (
                <span title={ticket.assignee.name}>
                  <Avatar name={ticket.assignee.name} />
                  <span className="sr-only">{ticket.assignee.name}</span>
                </span>
              )}
            </Cell>
          )}
        </Row>
      ))}
    </Table>
  );
}
