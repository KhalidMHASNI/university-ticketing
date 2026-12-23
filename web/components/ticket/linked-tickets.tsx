import { useLocale, useTranslations } from "next-intl";
import { linkTickets, unlinkTicket } from "@/app/[locale]/(app)/tickets/actions";
import { ActionForm, FormDetails, SubmitButton, TextField } from "@/components/form";
import { StatusBadge } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { Link } from "@/i18n/navigation";
import type { TicketDetail } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { formatNumber } from "@/lib/format";
import { ticketsHref } from "@/lib/ticket-query";

type Linked = TicketDetail["linkedTickets"][number];

/** For the unit only: the tickets that report one wide problem, resolved together with their main ticket. */
export function LinkedTickets({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations("linked");
  const locale = useLocale();
  const { number, status, mainTicket, linkedTickets } = ticket;
  const count = linkedTickets.length;
  const isOpen = status !== "RESOLVED" && status !== "CLOSED";
  if (!isOpen && !mainTicket && count === 0) return null;
  return (
    <Panel
      title={t("title")}
      actions={
        count > 0 && (
          <Link href={ticketsHref({ mainNumber: String(number) })} className="link text-sm">
            {t("showInList")}
          </Link>
        )
      }
    >
      {/* Always there: it holds the outcome after the last one has left */}
      <ActionForm action={unlinkTicket} done={t("done")}>
        {mainTicket ? (
          <>
            <h3 className="mb-2 text-sm">{t("linkedTo")}</h3>
            <LinkedTicket linked={mainTicket} />
            <p className="my-2 text-sm text-muted">{isOpen && t("followsMain")}</p>
            {status !== "CLOSED" && <Unlink number={number} />}
          </>
        ) : count > 0 ? (
          <>
            <h3 className="mb-2 text-sm">{t("count", { count, n: formatNumber(count, locale) })}</h3>
            <ul className="max-h-96 divide-y divide-line overflow-y-auto">
              {linkedTickets.map((linked) => (
                <li key={linked.number} className="grid gap-1.5 py-3 first:pt-0">
                  <LinkedTicket linked={linked} />
                  {linked.status !== "CLOSED" && <Unlink number={linked.number} />}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-muted">{t("intro")}</p>
        )}
      </ActionForm>
      <ActionForm action={linkTickets.bind(null, number)} done={t("done")} active={isOpen && !mainTicket} className="mt-3">
        <FormDetails summary={t("link")} className="text-accent">
          <div className="mt-2 grid gap-3">
            <TextField name="numbers" label={t("numbers")} hint={t("numbersHint")} />
            <SubmitButton className="button-secondary w-fit">{t("submit")}</SubmitButton>
          </div>
        </FormDetails>
      </ActionForm>
    </Panel>
  );
}

function LinkedTicket({ linked }: { linked: Linked }) {
  const t = useTranslations("ticketList");
  const locale = useLocale();
  return (
    <div className="min-w-0">
      <Link href={`/tickets/${linked.number}`} className="link font-medium [overflow-wrap:anywhere]">
        <bdi>{linked.subject}</bdi>
      </Link>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <span>{t("number", { number: String(linked.number) })}</span>
        <span>{entityName(linked.entity, locale)}</span>
        <StatusBadge status={linked.status} />
      </p>
    </div>
  );
}

function Unlink({ number }: { number: number }) {
  const t = useTranslations("linked");
  return (
    <div>
      <SubmitButton name="ticket" value={String(number)} className="button-quiet px-2 text-sm">
        {t("unlink", { number: String(number) })}
      </SubmitButton>
    </div>
  );
}
