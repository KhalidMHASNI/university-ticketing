import { useLocale, useTranslations } from "next-intl";
import type { Ticket } from "@/lib/api";
import { dueState } from "@/lib/due";
import { formatDate, formatRelative } from "@/lib/format";

const styles = {
  onTime: { text: "text-muted", bar: "fill-accent" },
  soon: { text: "font-semibold text-waiting", bar: "fill-waiting" },
  overdue: { text: "font-semibold text-danger", bar: "fill-danger" },
  paused: { text: "text-muted", bar: "fill-control" },
  met: { text: "text-muted", bar: "" },
  missed: { text: "text-muted", bar: "" },
};

/** The time left for a ticket: in words, and for one that is still open as a line that fills up. */
export function Due({ ticket }: { ticket: Pick<Ticket, "createdAt" | "dueAt" | "overdue" | "resolvedAt" | "status"> }) {
  const t = useTranslations("ui.due");
  const locale = useLocale();
  const { state, elapsed } = dueState(ticket);
  const { text, bar } = styles[state];
  return (
    <span className={`inline-grid gap-1 text-sm ${text}`} title={formatDate(ticket.dueAt, locale)} suppressHydrationWarning>
      {t(state, { when: formatRelative(ticket.dueAt, locale) })}
      {bar && <Progress value={elapsed} className={bar} />}
    </span>
  );
}

/** From 0 to 1, as wide as what holds it. Only a drawing: say the value next to it. An attribute, not a style, because of the page's CSP. */
export function Progress({ value, className = "fill-accent" }: { value: number; className?: string }) {
  return (
    <svg className="h-1 w-0 min-w-full overflow-hidden rounded-full bg-closed-soft rtl:-scale-x-100" aria-hidden="true" suppressHydrationWarning>
      <rect width={`${Math.round(Math.min(Math.max(value, 0), 1) * 100)}%`} height="100%" className={className} suppressHydrationWarning />
    </svg>
  );
}
