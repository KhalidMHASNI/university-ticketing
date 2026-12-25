import { useLocale, useTranslations } from "next-intl";
import { ViewTransition } from "react";
import type { Message } from "@/lib/api";
import { type TicketEvent, timeline } from "@/lib/conversation";
import { inLanguage } from "@/lib/languages";
import { HistoryList } from "./history-list";
import { Avatar } from "./ui/avatar";
import { Icon } from "./ui/icon";
import { Time } from "./ui/time";

interface MessageListProps {
  messages: Message[];
  /** What else happened, shown between the messages */
  events?: TicketEvent[];
  /** A colleague of theirs may write too, and gets no label */
  requesterId?: string;
}

// Two sides of one conversation: the entity at the start, the unit at the end, each with its own surface
const looks = {
  internal: "internal-note ms-auto rounded-se-xs",
  unit: "ms-auto rounded-lg rounded-se-xs bg-accent-soft p-4",
  requester: "rounded-lg rounded-ss-xs bg-surface p-4 shadow-panel",
};

/** What an agent ticked as missing, in the language of whoever reads it. */
export function AskedPoints({ points }: Pick<Message, "points">) {
  const t = useTranslations("ask");
  const locale = useLocale();
  return (
    <>
      <p className="font-semibold">{t("asked")}</p>
      <ul className="mt-1 grid list-disc gap-1 ps-5">
        {points.map((point) => (
          <li key={point.textFr} className="[overflow-wrap:anywhere]">
            {inLanguage(point, "text", locale)}
          </li>
        ))}
      </ul>
    </>
  );
}

export function MessageList({ messages, events = [], requesterId }: MessageListProps) {
  const t = useTranslations();
  if (messages.length === 0) return <p className="text-sm text-muted">{t("ticket.noMessages")}</p>;
  return (
    <ol className="grid gap-4">
      {timeline(messages, events).map((item) => {
        if (Array.isArray(item)) {
          return (
            <li key={`event ${item[0]!.id}`}>
              <HistoryList history={item} />
            </li>
          );
        }
        const { id, author, fromStaff, body, points, internal, createdAt } = item;
        return (
          <ViewTransition key={id} enter="message" default="none">
            <li
              id={`message-${id}`}
              tabIndex={-1}
              className={`w-[calc(100%-1.5rem)] max-w-184 min-w-0 sm:w-[calc(100%-5rem)] ${looks[internal ? "internal" : fromStaff ? "unit" : "requester"]}`}
            >
              {internal && (
                <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-note">
                  <Icon name="lock" className="size-4" />
                  {t("ticket.note")}
                </p>
              )}
              <div className={`flex items-center gap-x-2.5 text-sm ${internal ? "" : "text-muted"}`}>
                <Avatar name={author.name} className="size-8 text-xs" />
                <p className="flex min-w-0 grow flex-wrap items-baseline gap-x-2.5">
                  <bdi className="text-base font-semibold text-ink">{author.name}</bdi>
                  {(fromStaff || author.id === requesterId) && <span>{t(fromStaff ? "workplace.unit" : "tickets.requester")}</span>}
                  <span className="sm:ms-auto">
                    <Time value={createdAt} exact />
                  </span>
                </p>
              </div>
              {points.length > 0 && (
                <div className="mt-3">
                  <AskedPoints points={points} />
                </div>
              )}
              {body && (
                <p dir="auto" className="user-text mt-3">
                  {body}
                </p>
              )}
            </li>
          </ViewTransition>
        );
      })}
    </ol>
  );
}
