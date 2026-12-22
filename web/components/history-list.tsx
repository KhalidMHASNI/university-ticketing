import { useTranslations } from "next-intl";
import type { HistoryEntry, Status } from "@/lib/api";
import { statusValues } from "@/lib/api-schema";
import { isolate } from "@/lib/format";
import { DateTime } from "./date-time";

export function HistoryList({ history }: { history: HistoryEntry[] }) {
  const t = useTranslations();
  // `from` and `to` are statuses in some entries and names in others
  const describe = (value: string | null) =>
    statusValues.includes(value as Status) ? t(`statuses.${value as Status}`) : isolate(value ?? "");
  return (
    <ol className="mt-3 grid gap-3 border-s-2 border-line ps-4">
      {history.map(({ id, actor, type, from, to, at }) => (
        <li key={id} className="text-sm">
          <p className="[overflow-wrap:anywhere]">
            {t(`history.${type === "ASSIGNEE" && to === null ? "UNASSIGNED" : type}`, {
              actor: isolate(actor.name),
              from: describe(from),
              to: describe(to),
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
