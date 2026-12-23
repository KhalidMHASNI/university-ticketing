import { useTranslations } from "next-intl";
import { Star } from "@/components/zellige";
import { Time } from "@/components/ui/time";
import type { TicketDetail } from "@/lib/api";
import { journey } from "@/lib/conversation";

/** The line that the ticket travels, lit as far as it got. While the ticket waits, the light is cut there. */
export function JourneyLine({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations();
  const waits = ticket.status === "WAITING";
  return (
    <ol aria-label={t("workplace.journey")} className="panel mb-6 grid grid-cols-[repeat(3,minmax(0,1fr))_auto] px-4 py-4 sm:px-5">
      {journey(ticket).map(({ status, state, at }, index) => {
        const isCurrent = state === "current";
        const reached = state !== "ahead";
        return (
          <li key={status} aria-current={isCurrent ? "step" : undefined} className="min-w-0 text-sm max-sm:whitespace-nowrap">
            <span className="mb-2 flex items-center" aria-hidden="true">
              <Star
                className={
                  isCurrent
                    ? waits
                      ? "size-6 fill-waiting-soft stroke-waiting stroke-4"
                      : "size-6 text-accent"
                    : reached
                      ? "size-6 text-accent"
                      : "size-6 fill-sunken stroke-control stroke-3"
                }
              />
              {index < 3 && <span className={`tile-row mx-1 h-1.5 grow ${state === "done" ? "bg-accent" : "bg-line"}`} />}
            </span>
            {/* A narrow screen has room for one name: where the ticket is */}
            <span className={`block pe-2 ${isCurrent ? `font-semibold ${waits ? "text-waiting" : ""}` : "text-muted max-sm:sr-only"}`}>
              {t(`statuses.${status}`)}
              {reached && !isCurrent && <span className="sr-only"> ({t("workplace.passed")})</span>}
            </span>
            {at && (
              <span className={`block pe-2 text-muted ${isCurrent ? "" : "max-sm:hidden"}`}>
                <Time value={at} />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
