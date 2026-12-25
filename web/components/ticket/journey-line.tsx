import { useTranslations } from "next-intl";
import { DateTime } from "@/components/date-time";
import { placed } from "@/components/ui/badge";
import type { TicketDetail } from "@/lib/api";
import { journey } from "@/lib/conversation";
import { JourneyStar } from "./journey-star";

/** The four stations of a ticket, and its star. */
export function JourneyLine({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations();
  return (
    <div className="panel mb-6 flex items-center gap-4 px-5 py-4 sm:gap-7">
      <JourneyStar status={ticket.status} placed={placed[ticket.status]} className="size-14 text-accent sm:size-16" />
      <ol aria-label={t("workplace.journey")} className="grid min-w-0 grow grid-cols-4 gap-x-1.5 sm:gap-x-2.5">
        {journey(ticket).map(({ status, state, at }, index) => {
          const isCurrent = state === "current";
          return (
            <li key={index} aria-current={isCurrent ? "step" : undefined} className="min-w-0 text-sm max-sm:whitespace-nowrap">
              <span className="mb-2.5 block h-1.5 overflow-hidden rounded-full bg-hover" aria-hidden="true">
                <span className={`block h-full origin-left rounded-full bg-accent transition-[scale] duration-250 rtl:origin-right ${state === "ahead" ? "scale-x-0" : ""}`} />
              </span>
              {/* A narrow screen has room for one name: where the ticket is */}
              <span className={`block ${isCurrent ? "font-semibold" : "text-muted max-sm:sr-only"}`}>
                {t(`statuses.${status}`)}
                {state === "done" && <span className="sr-only"> ({t("workplace.passed")})</span>}
              </span>
              {at && (
                <span className={`block text-muted ${isCurrent ? "" : "max-sm:hidden"}`}>
                  <DateTime value={at} />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
