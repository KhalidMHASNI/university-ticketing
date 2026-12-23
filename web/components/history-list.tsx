import { useTranslations } from "next-intl";
import type { HistoryEntry } from "@/lib/api";
import { isolate } from "@/lib/format";
import { DateTime } from "./date-time";

export function HistoryList({ history }: { history: HistoryEntry[] }) {
  const t = useTranslations();
  // `from` and `to` are values of the contract in some entries and names in others
  const texts = { STATUS: "statuses", CATEGORY: "categories", PRIORITY: "priorities" } as const;
  const describe = (type: HistoryEntry["type"], value: string | null) =>
    type in texts && value !== null
      ? t(`${texts[type as keyof typeof texts]}.${value}` as "statuses.NEW")
      : isolate(value ?? "");
  return (
    <ol className="ms-1 grid gap-4 border-s-2 border-line ps-4">
      {history.map(({ id, actor, type, from, to, at }) => (
        <li key={id} className="relative text-sm before:absolute before:-start-5.25 before:top-1.5 before:size-2 before:rounded-full before:bg-control">
          <p className="[overflow-wrap:anywhere]">
            {t(`history.${type === "ASSIGNEE" && to === null ? "UNASSIGNED" : type}`, {
              actor: isolate(actor.name),
              from: describe(type, from),
              to: describe(type, to),
            })}
          </p>
          <p className="text-muted">
            <DateTime value={at} />
          </p>
        </li>
      ))}
    </ol>
  );
}
