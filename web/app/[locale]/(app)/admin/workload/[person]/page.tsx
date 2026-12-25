import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { TicketPicks } from "@/components/admin/ticket-picks";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, SelectField, SubmitButton } from "@/components/form";
import { PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { Due } from "@/components/ui/due";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Link } from "@/i18n/navigation";
import { adminApi } from "@/lib/admin";
import type { Load, Ticket } from "@/lib/api";
import { isUuid } from "@/lib/form";
import { formatNumber, isolate } from "@/lib/format";
import { moveTickets } from "../../actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("workload"))("handOver") };
}

export default async function HandOverPage({ params }: PageProps<"/[locale]/admin/workload/[person]">) {
  const { person: asked } = await params;
  if (asked !== "none" && !isUuid(asked)) notFound();
  const from = asked === "none" ? null : asked;
  const [loads, tickets] = await Promise.all([
    adminApi<Load[]>("/api/workload"),
    adminApi<Ticket[]>(`/api/workload/tickets${from ? `?assignee=${from}` : ""}`),
  ]);
  if (!loads.ok) return <FailureMessage failure={loads.failure} />;
  if (!tickets.ok) return <FailureMessage failure={tickets.failure} />;

  const t = await getTranslations();
  const locale = await getLocale();
  // Somebody who is no longer an agent leaves the list with their last ticket
  const load = loads.data.find(({ person }) => (person?.id ?? null) === from);
  const total = (load?.open ?? 0) + (load?.waiting ?? 0);
  const name = load?.person?.name;
  return (
    <>
      <PageHeader
        title={from === null ? t("workload.ofNobody") : name ? t("workload.of", { name: isolate(name) }) : t("workload.handOver")}
        trail={[{ href: "/admin/workload", label: t("workload.title") }]}
        description={t("workload.count", { count: total, n: formatNumber(total, locale) })}
      />
      <Panel flush>
        {/* Always there: it holds the outcome of the last move */}
        <ActionForm action={moveTickets.bind(null, from)} done={t("workload.moved")}>
          {tickets.data.length > 0 && (
            <>
              <div className="flex flex-wrap items-end gap-3 p-5">
                <SelectField
                  name="to"
                  label={t("workload.to")}
                  required
                  options={[
                    { value: "", label: t("workload.choose") },
                    ...loads.data.flatMap(({ person, agent }) => (person && agent && person.id !== from ? [{ value: person.id, label: person.name }] : [])),
                    ...(from ? [{ value: "none", label: t("workload.nobody") }] : []),
                  ]}
                />
                <SubmitButton>{t("workload.move")}</SubmitButton>
                <p className="basis-full text-sm text-muted">
                  {t("workload.hint")}
                  {total > tickets.data.length && ` ${t("workload.first", { count: tickets.data.length, n: formatNumber(tickets.data.length, locale) })}`}
                </p>
              </div>
              <TicketPicks
                label={t("workload.picks")}
                tickets={tickets.data.map((ticket) => ({
                  number: ticket.number,
                  content: (
                    <>
                      <span className="block [overflow-wrap:anywhere]">
                        <Link href={`/tickets/${ticket.number}`} className="link font-semibold">
                          {t("ticket.title", { number: String(ticket.number) })}
                        </Link>{" "}
                        <bdi>{ticket.subject}</bdi>
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                        <StatusBadge status={ticket.status} />
                        <PriorityBadge priority={ticket.priority} />
                        <Due ticket={ticket} />
                      </span>
                    </>
                  ),
                }))}
              />
            </>
          )}
        </ActionForm>
      </Panel>
    </>
  );
}
