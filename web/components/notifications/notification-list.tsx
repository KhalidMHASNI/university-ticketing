"use client";

import { useTranslations } from "next-intl";
import { markRead } from "@/app/[locale]/(app)/notifications/actions";
import { ActionForm, SubmitButton } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { Icon, type IconName } from "@/components/ui/icon";
import { LinkPending } from "@/components/ui/link-pending";
import { Time } from "@/components/ui/time";
import { Link } from "@/i18n/navigation";
import type { Notification } from "@/lib/api";
import { emptyForm, type FormAction } from "@/lib/form";
import { isolate } from "@/lib/format";

const looks: Record<Notification["type"], { icon: IconName; className: string }> = {
  NEW_TICKET: { icon: "ticket", className: "bg-new-soft text-new" },
  OPENED_FOR_YOU: { icon: "ticket", className: "bg-new-soft text-new" },
  ASSIGNED: { icon: "user", className: "bg-progress-soft text-progress" },
  REPLY: { icon: "reply", className: "bg-sunken text-muted" },
  INTERNAL_NOTE: { icon: "lock", className: "bg-note-soft text-note" },
  STATUS: { icon: "refresh", className: "bg-sunken text-muted" },
  OVERDUE: { icon: "clock", className: "bg-danger-soft text-danger" },
  REMINDER: { icon: "clock", className: "bg-waiting-soft text-waiting" },
  CLOSING_SOON: { icon: "clock", className: "bg-waiting-soft text-waiting" },
};

interface NotificationListProps {
  notifications: Notification[];
  /** Instead of markRead itself, for a list that has to be fetched again afterwards */
  action?: FormAction;
}

/** One form around everything: what a button did is said in a place that is still there afterwards. */
export function NotificationList({ notifications, action = markRead }: NotificationListProps) {
  const t = useTranslations("notifications");
  const unread = notifications.some(({ read }) => !read);
  return (
    <ActionForm action={action} done={t("marked")}>
      {unread && (
        <div className="mb-2 flex justify-end">
          <SubmitButton name="id" value="all" className="button-secondary">
            <Icon name="check" />
            {t("markAll")}
          </SubmitButton>
        </div>
      )}
      <ul className="overflow-hidden rounded-lg bg-surface shadow-panel">
        {notifications.map(({ id, type, ticketNumber, subject, actor, at, read }) => (
          <li key={id} className="relative flex items-start gap-3 border-b border-line px-4 py-3 transition-colors last:border-0 hover:bg-hover">
            {/* The lamp: lit until it is read */}
            {!read && <span aria-hidden="true" className="absolute inset-y-3 start-0 w-0.75 rounded-full bg-accent" />}
            <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-md ${looks[type].className}`}>
              <Icon name={looks[type].icon} />
            </span>
            <div className="min-w-0 grow">
              <Link
                href={`/tickets/${ticketNumber}`}
                prefetch={false}
                onClick={() => {
                  if (read) return;
                  const form = new FormData();
                  form.set("id", String(id));
                  void markRead(emptyForm, form).catch(() => {});
                }}
                className={`block [overflow-wrap:anywhere] after:absolute after:inset-0 hover:text-accent ${read ? "" : "font-semibold"}`}
              >
                {t(`types.${type}`, { actor: isolate(actor?.name ?? ""), number: String(ticketNumber) })}
                <LinkPending />
              </Link>
              {/* Its own direction, so that the end is cut and not the beginning, on the side of the page */}
              <p dir="auto" className="truncate text-sm [text-align:match-parent] text-muted">
                {subject}
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                {!read && <Badge tone="accent">{t("unread")}</Badge>}
                <Time value={at} />
              </p>
            </div>
            {!read && (
              <SubmitButton name="id" value={String(id)} className="button-quiet relative -me-1.5 shrink-0 px-2" title={t("markOne")}>
                <Icon name="check" />
                <span className="sr-only">{t("markOneOf", { number: String(ticketNumber) })}</span>
              </SubmitButton>
            )}
          </li>
        ))}
      </ul>
    </ActionForm>
  );
}
