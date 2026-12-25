import { useLocale, useTranslations } from "next-intl";
import type { Ticket } from "@/lib/api";
import { dueState } from "@/lib/due";
import { formatDate, formatRelative } from "@/lib/format";
import { daysFromNow } from "@/lib/needed";
import { Icon } from "./icon";

const styles = {
  onTime: "text-muted",
  soon: "font-semibold text-waiting",
  overdue: "font-semibold text-danger",
  paused: "text-muted",
  met: "text-muted",
  missed: "text-muted",
};

/** The time left for a ticket: in words, coloured only when it asks for something. Says when it is needed earlier. */
export function Due({ ticket }: { ticket: Pick<Ticket, "createdAt" | "dueAt" | "neededBeforeDue" | "neededOn" | "overdue" | "resolvedAt" | "status"> }) {
  const t = useTranslations("ui.due");
  const locale = useLocale();
  const { state } = dueState(ticket);
  return (
    <span className={`inline-block align-middle text-sm ${styles[state]}`} title={formatDate(ticket.dueAt, locale)} suppressHydrationWarning>
      {t(state, { when: formatRelative(ticket.dueAt, locale) })}
      {ticket.neededBeforeDue && ticket.neededOn && (
        <span className="block font-semibold text-danger" suppressHydrationWarning>
          <Icon name="calendar" className="me-1 inline size-4 align-text-bottom" />
          {t("needed", { when: daysFromNow(ticket.neededOn, locale) })}
        </span>
      )}
    </span>
  );
}

/** From 0 to 1, as wide as what holds it. Only a drawing: say the value next to it. An attribute, not a style, because of the page's CSP. */
export function Progress({ value, className = "fill-accent" }: { value: number; className?: string }) {
  return (
    <svg className="h-2 w-0 min-w-full rounded-full bg-hover rtl:-scale-x-100" aria-hidden="true">
      <rect width={`${Math.round(Math.min(Math.max(value, 0), 1) * 100)}%`} height="100%" rx="4" className={className} />
    </svg>
  );
}
