import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DateTime } from "@/components/date-time";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, FormDetails, SelectField, SubmitButton, TextField } from "@/components/form";
import { HistoryList } from "@/components/history-list";
import { MessageList } from "@/components/message-list";
import { PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { Due } from "@/components/ui/due";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { api, getMe, getTicket, type Person } from "@/lib/api";
import { entityName } from "@/lib/entity-name";
import { isTicketNumber } from "@/lib/form";
import { addNote, assignTicket, moveTicket, sendReply } from "../actions";

type Props = PageProps<"/[locale]/tickets/[number]">;

async function loadTicket({ params }: Props) {
  const { number } = await params;
  if (!isTicketNumber(number)) notFound();
  const ticket = await getTicket(number);
  if (!ticket.ok && ticket.failure === "notFound") notFound();
  return ticket;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const t = await getTranslations();
  const ticket = await loadTicket(props);
  if (!ticket.ok) return { title: t(`failures.${ticket.failure}.title`) };
  return { title: `${t("ticket.title", { number: String(ticket.data.number) })} - ${ticket.data.subject}` };
}

export default async function TicketPage(props: Props) {
  const [me, result] = await Promise.all([getMe(), loadTicket(props)]);
  if (!me.ok) return <FailureMessage failure={me.failure} />;
  if (!result.ok) return <FailureMessage failure={result.failure} />;

  const ticket = result.data;
  const isRequester = me.data.role === "REQUESTER";
  const isClosed = ticket.status === "CLOSED";
  const agents = isRequester || isClosed ? null : await api<Person[]>("/api/agents");
  const t = await getTranslations();

  // Somebody who is no longer an agent can still be the assignee
  const { assignee } = ticket;
  const assignable = agents?.ok ? agents.data : [];
  const isListed = assignable.some(({ id }) => id === assignee?.id);

  return (
    <>
      <PageHeader
        trail={[{ href: "/tickets", label: t("tickets.title") }]}
        title={<bdi>{ticket.subject}</bdi>}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span>{t("ticket.title", { number: String(ticket.number) })}</span>
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            <Due ticket={ticket} />
          </span>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)] lg:grid-rows-[auto_1fr]">
        {/* First in the page, beside the conversation on a wide screen */}
        <div className="grid min-w-0 content-start gap-6 lg:col-start-2">
          <Panel>
            <div className="grid gap-5">
              <dl className="fields grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <div>
                  <dt>{t("tickets.entity")}</dt>
                  <dd>{entityName(ticket.entity, await getLocale())}</dd>
                </div>
                <div>
                  <dt>{t("tickets.requester")}</dt>
                  <dd>
                    <bdi>{ticket.requester.name}</bdi>
                  </dd>
                </div>
                <div>
                  <dt>{t("tickets.assignee")}</dt>
                  <dd>{assignee ? <bdi>{assignee.name}</bdi> : t("tickets.nobody")}</dd>
                </div>
                <div>
                  <dt>{t("tickets.category")}</dt>
                  <dd>{t(`categories.${ticket.category}`)}</dd>
                </div>
                <div>
                  <dt>{t("tickets.created")}</dt>
                  <dd>
                    <DateTime value={ticket.createdAt} />
                  </dd>
                </div>
                <div>
                  <dt>{t("tickets.updated")}</dt>
                  <dd>
                    <DateTime value={ticket.updatedAt} />
                  </dd>
                </div>
              </dl>
              {/* Always there, even without a button: it holds the outcome of the last move */}
              <ActionForm action={moveTicket.bind(null, ticket.number)} done={t("ticket.moved")}>
                {ticket.allowedStatuses.length > 0 && (
                  <fieldset className="flex flex-wrap gap-2">
                    <legend className="mb-1.5 text-sm font-semibold">{t("ticket.move")}</legend>
                    {ticket.allowedStatuses
                      .filter((status) => status !== "CLOSED")
                      .map((status) => (
                        <SubmitButton key={status} name="status" value={status} className="button-secondary">
                          {ticket.status === "RESOLVED" && status === "IN_PROGRESS" ? t("ticket.reopen") : t(`moves.${status}`)}
                        </SubmitButton>
                      ))}
                    {/* The only move without a way back: never one tap away, least of all when buttons shift after an action */}
                    {ticket.allowedStatuses.includes("CLOSED") && (
                      <details className="basis-full">
                        <summary className="w-fit py-1 text-sm font-medium text-accent">{t("ticket.close")}</summary>
                        <p className="mt-1 mb-2 text-sm">{t("ticket.closeWarning")}</p>
                        <SubmitButton name="status" value="CLOSED" className="button-danger">
                          {t("moves.CLOSED")}
                        </SubmitButton>
                      </details>
                    )}
                  </fieldset>
                )}
              </ActionForm>
              {agents && !agents.ok && <p>{t(`failures.${agents.failure}.title`)}</p>}
              {!isRequester && (!agents || agents.ok) && (
                <ActionForm
                  action={assignTicket.bind(null, ticket.number)}
                  done={t("ticket.assigned")}
                  active={!isClosed}
                  className="flex flex-wrap items-end gap-2"
                >
                  <SelectField
                    name="assigneeId"
                    label={t("ticket.assign")}
                    value={assignee?.id}
                    options={[
                      { value: "", label: t("tickets.nobody") },
                      ...(assignee && !isListed ? [assignee] : []).concat(assignable).map(({ id, name }) => ({ value: id, label: name })),
                    ]}
                  />
                  <SubmitButton className="button-secondary">{t("ticket.assignSubmit")}</SubmitButton>
                  {assignee?.id !== me.data.id && (
                    <SubmitButton name="take" value={me.data.id} className="button-secondary">
                      {t("ticket.take")}
                    </SubmitButton>
                  )}
                </ActionForm>
              )}
            </div>
          </Panel>
        </div>
        <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <Panel title={t("ticket.description")}>
            <p dir="auto" className="user-text">
              {ticket.description}
            </p>
          </Panel>

          <h2 className="mt-8 mb-3 text-lg">{t("ticket.messages")}</h2>
          <MessageList messages={ticket.messages} />

          {isClosed && <Notice className="mt-5">{t("ticket.closed")}</Notice>}
          <ActionForm
            action={sendReply.bind(null, ticket.number)}
            done={t("ticket.replySent")}
            active={!isClosed}
            className="panel mt-5 p-5"
          >
            <h3 className="mb-3 text-lg">{t("ticket.reply")}</h3>
            <TextField
              name="body"
              label={t("ticket.replyText")}
              hint={t(isRequester ? "ticket.replyHintRequester" : "ticket.replyHintAgent")}
              rows={5}
            />
            <div className="mt-3">
              <SubmitButton>{t(isRequester ? "ticket.sendToUnit" : "ticket.sendToRequester")}</SubmitButton>
            </div>
          </ActionForm>
          {!isRequester && (
            <ActionForm
              action={addNote.bind(null, ticket.number)}
              done={t("ticket.noteSaved")}
              active={!isClosed}
              className="internal-note mt-5"
            >
              {/* Closed at first: writing a note is a choice, and the reply form is not next to a twin */}
              <FormDetails summary={t("ticket.addNote")} className="text-note">
                <div className="mt-2">
                  <TextField name="body" label={t("ticket.noteText")} hint={t("ticket.noteHint")} rows={4} />
                  <div className="mt-3">
                    <SubmitButton className="button-secondary">{t("ticket.saveNote")}</SubmitButton>
                  </div>
                </div>
              </FormDetails>
            </ActionForm>
          )}
        </div>
        <Panel className="self-start lg:col-start-2" title={t("ticket.history")}>
          <HistoryList history={ticket.history} />
        </Panel>
      </div>
    </>
  );
}
