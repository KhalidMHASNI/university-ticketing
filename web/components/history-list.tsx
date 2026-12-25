import { useLocale, useTranslations } from "next-intl";
import type { HistoryEntry, Status } from "@/lib/api";
import type { TicketEvent } from "@/lib/conversation";
import { formatDay, isolate } from "@/lib/format";
import { FileLink } from "./ticket/file-link";
import { StatusTrack } from "./ui/badge";
import { Icon } from "./ui/icon";
import { Time } from "./ui/time";

const statusColors: Record<Status, string> = {
  NEW: "text-new",
  IN_PROGRESS: "text-progress",
  WAITING: "text-waiting",
  RESOLVED: "text-resolved",
  CLOSED: "text-closed",
};

/** Some entries need other words when there is nothing before or after. */
function sentence({ type, from, to, actor }: HistoryEntry) {
  if (type === "STATUS" && !actor) return "STATUS_BY_ITSELF";
  if (type === "ASSIGNEE" && to === null) return "UNASSIGNED";
  if (type === "NEEDED_ON" && from === null) return "NEEDED_ON_SET";
  return type === "NEEDED_ON" && to === null ? "NEEDED_ON_REMOVED" : type;
}

/** What happened to the ticket, as stops on a line. */
export function HistoryList({ history }: { history: TicketEvent[] }) {
  const t = useTranslations();
  const locale = useLocale();
  // `from` and `to` are values of the contract in some entries and names in others
  const texts = { STATUS: "statuses", CATEGORY: "categories", PRIORITY: "priorities" } as const;
  const describe = (type: HistoryEntry["type"], value: string | null) =>
    type in texts && value !== null
      ? t(`${texts[type as keyof typeof texts]}.${value}` as "statuses.NEW")
      : (type === "NEEDED_ON" || type === "CLOSING") && value !== null
        ? formatDay(value, locale)
        : isolate(value ?? "");
  return (
    <ol className="grid gap-1.5">
      {history.map((event) => (
        <li
          key={event.id}
          className="flex items-center gap-3 text-sm text-muted before:h-px before:min-w-3 before:grow before:bg-line after:h-px after:min-w-3 after:grow after:bg-line"
        >
          <span className="flex min-w-0 items-baseline gap-2">
            {event.type === "STATUS" && (
              <StatusTrack status={event.to as Status} className={`h-1.5 w-5 self-center ${statusColors[event.to as Status]}`} />
            )}
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {event.type === "FILE" ? (
                <>
                  {event.file.internal && <Icon name="lock" className="me-1 inline size-4 align-text-bottom text-note" />}
                  {t(event.file.internal ? "files.addedInternal" : "files.added", { actor: isolate(event.actor.name) })}{" "}
                  <FileLink file={event.file} number={event.number} />
                </>
              ) : (
                t(`history.${sentence(event)}`, {
                  actor: isolate(event.actor?.name ?? ""),
                  from: describe(event.type, event.from),
                  to: describe(event.type, event.to),
                })
              )}{" "}
              <span className="whitespace-nowrap">
                (<Time value={event.at} />)
              </span>
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
