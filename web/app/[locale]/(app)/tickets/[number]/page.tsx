import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";
import { DateTime } from "@/components/date-time";
import { FailureMessage } from "@/components/failure-message";
import { ActionForm, FormDetails, OneFormAtATime, RequestId, SelectField, SubmitButton, TextField } from "@/components/form";
import { AskedPoints, MessageList } from "@/components/message-list";
import { ServiceIcon } from "@/components/service-icon";
import { Files } from "@/components/ticket/files";
import { JourneyLine } from "@/components/ticket/journey-line";
import { JourneyStar } from "@/components/ticket/journey-star";
import { LinkedTickets } from "@/components/ticket/linked-tickets";
import { PointsField } from "@/components/ticket/points-field";
import { RatingField } from "@/components/ticket/rating-field";
import { ReplyTemplates } from "@/components/ticket/reply-templates";
import { TicketNews } from "@/components/ticket/ticket-news";
import { Avatar } from "@/components/ui/avatar";
import { placed, PriorityBadge, StatusIcon } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Due } from "@/components/ui/due";
import { Icon } from "@/components/ui/icon";
import { LinkPending } from "@/components/ui/link-pending";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { api, getMe, getRole, getTicket, type Person, type Template } from "@/lib/api";
import { categoryValues, priorityValues } from "@/lib/api-schema";
import { entityName } from "@/lib/entity-name";
import { isFileOutcome, MAX_MEGABYTES } from "@/lib/files";
import { isTicketNumber } from "@/lib/form";
import { formatDay, formatNumber, formatRelative, isolate } from "@/lib/format";
import { inLanguage } from "@/lib/languages";
import { daysFromNow, neededDays } from "@/lib/needed";
import { openedFrom, ticketHref, ticketsHref } from "@/lib/ticket-query";
import { ticketState } from "@/lib/ticket-state";
import { addNote, askForPoints, assignTicket, classifyTicket, moveTicket, rateTicket, sendReply, setNeededDay } from "../actions";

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
  const isRequester = (await getRole()) === "REQUESTER";
  const [me, result, ...lists] = await Promise.all([
    getMe(),
    loadTicket(props),
    isRequester ? null : api<Person[]>("/api/agents"),
    isRequester ? null : api<Template[]>("/api/templates"),
  ]);
  if (!me.ok) return <FailureMessage failure={me.failure} />;
  if (!result.ok) return <FailureMessage failure={result.failure} />;

  const ticket = result.data;
  const isClosed = ticket.status === "CLOSED";
  const canRate = me.data.id === ticket.requester.id && (isClosed || ticket.status === "RESOLVED");
  const [agents, templates] = isClosed ? [null, null] : lists;
  const t = await getTranslations();
  const locale = await getLocale();
  const searchParams = await props.searchParams;
  const { file: fileOutcome, missing } = searchParams;
  const { list, rest } = openedFrom(searchParams);

  // Somebody who is no longer an agent can still be the assignee
  const { assignee } = ticket;
  // An agent may have typed it for them, during a call
  const author = ticket.history.find(({ type }) => type === "CREATED")?.actor ?? ticket.requester;
  const isTyped = author.id !== ticket.requester.id;
  const assignable = agents?.ok ? agents.data : [];
  const isListed = assignable.some(({ id }) => id === assignee?.id);
  const followers = ticket.linkedTickets.filter(({ status }) => status !== "RESOLVED" && status !== "CLOSED").length;
  const answers = ticket.messages.filter(({ fromStaff, internal }) => fromStaff && !internal);
  const question = answers.at(-1);
  const version = <input type="hidden" name="version" value={ticket.version} />;

  const isOpen = !isClosed && ticket.status !== "RESOLVED";
  const [next] = rest;
  const nextTicket = next !== undefined && (
    <ButtonLink href={ticketHref(next, list, rest.slice(1))} prefetch={false} icon="next" className="flex-row-reverse">
      {t("ticket.next", { n: formatNumber(rest.length, locale) })}
      <LinkPending />
    </ButtonLink>
  );
  const resolvesToo = followers > 0 && (
    <p className="basis-full text-sm text-muted">{t("linked.resolvesToo", { count: followers, n: formatNumber(followers, locale) })}</p>
  );

  return (
    // The page itself does not move, and neither does what is in it when it opens
    <ViewTransition default="none">
      <OneFormAtATime>
        <PageHeader
          trail={[{ href: ticketsHref(list), label: t("tickets.title") }]}
          title={
            <ViewTransition name={`ticket-${ticket.number}`} share="subject" default="none">
              <bdi className="inline-block">{ticket.subject}</bdi>
            </ViewTransition>
          }
          description={
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span>{t("ticket.title", { number: String(ticket.number) })}</span>
              <span>{entityName(ticket.entity, locale)}</span>
              <PriorityBadge priority={ticket.priority} />
            </span>
          }
          actions={
            <>
              {!isRequester && nextTicket}
              <ButtonLink href={`/tickets/${ticket.number}/receipt`} prefetch={false} variant="quiet" icon="printer">
                {t("receipt.link")}
                <LinkPending />
              </ButtonLink>
              {me.data.role === "ADMIN" && (
                <ButtonLink href={`/admin/audit?view=reads&ticket=${ticket.number}`} prefetch={false} variant="quiet" icon="audit">
                  {t("audit.link")}
                  <LinkPending />
                </ButtonLink>
              )}
              {!isRequester && answers.some(({ points }) => points.length === 0) && !isOpen && (
                <ButtonLink href={`/tickets/${ticket.number}/article`} variant="quiet" icon="book">
                  {t("proposal.link")}
                  <LinkPending />
                </ButtonLink>
              )}
              {!isClosed && (
                <a href="#reply" className="button-secondary">
                  <Icon name="reply" />
                  {t("ticket.reply")}
                </a>
              )}
            </>
          }
        />

        {isFileOutcome(fileOutcome) && (
          <Notice role="alert" tone={fileOutcome === "added" ? "success" : "danger"} className="mb-6">
            {t(fileOutcome === "added" ? "files.uploaded" : `files.problems.${fileOutcome}`, { max: formatNumber(MAX_MEGABYTES, locale) })}
          </Notice>
        )}
        {typeof missing === "string" && /^[1-9]\d?$/.test(missing) && (
          <Notice role="alert" tone="warning" className="mb-6">
            {t("files.missing", { count: Number(missing), n: formatNumber(Number(missing), locale) })}
          </Notice>
        )}

        {isRequester && ticket.widerProblem && !isClosed && ticket.status !== "RESOLVED" && (
          <Notice className="mb-6" title={t("linked.widerTitle")}>
            {t("linked.widerText")}
          </Notice>
        )}

        {!isClosed && <TicketNews number={ticket.number} seen={ticketState(ticket)} />}

        {!isRequester && ticket.neededBeforeDue && ticket.neededOn && (
          <Notice tone="warning" className="mb-6" title={t("needed.tooSoon", { when: daysFromNow(ticket.neededOn, locale), due: formatRelative(ticket.dueAt, locale) })}>
            {t("needed.decide")}
          </Notice>
        )}

        {/* Before everything else: on a phone the conversation is far down */}
        {me.data.id === ticket.requester.id && ticket.status === "WAITING" && question && (
          <Notice tone="warning" className="mb-6" title={t("ticket.question", { name: isolate(question.author.name) })}>
            {question.points.length > 0 && <AskedPoints points={question.points} />}
            {question.body && (
              <p className="line-clamp-6 whitespace-pre-line [overflow-wrap:anywhere]" dir="auto">
                {question.body}
              </p>
            )}
            <a href="#reply" className="button mt-3">
              <Icon name="reply" />
              {t("ticket.answer")}
            </a>
          </Notice>
        )}

        {ticket.closesOn && (
          <Notice className="mb-6" title={t("followUp.closing", { when: formatDay(ticket.closesOn, locale) })}>
            {t(isRequester ? "followUp.closingText" : "followUp.closingStaff")}
          </Notice>
        )}

        <JourneyLine ticket={ticket} />

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,23rem)] lg:grid-rows-[auto_1fr] xl:gap-8">
          {/* First in the page, beside the conversation on a wide screen */}
          <Panel className="self-start lg:col-start-2">
            <div className="grid gap-5">
              <div>
                <h2 className="font-sans text-sm font-normal tracking-normal text-muted">{t("workplace.due")}</h2>
                <p className="mt-0.5 font-semibold">
                  <DateTime value={ticket.dueAt} />
                </p>
                <Due ticket={ticket} />
              </div>
              {/* Always there, even without a button: it holds the outcome of the last move */}
              <ActionForm action={moveTicket.bind(null, ticket.number)} done={t("ticket.moved")} className="print:hidden">
                {version}
                {ticket.allowedStatuses.length > 0 && (
                  <fieldset className="flex flex-wrap gap-2">
                    <legend className="mb-1.5 text-sm font-semibold">{t("ticket.move")}</legend>
                    {ticket.allowedStatuses
                      .filter((status) => status !== "CLOSED")
                      .map((status) => (
                        <SubmitButton key={status} name="status" value={status} className="button-secondary">
                          <StatusIcon status={status} />
                          {ticket.status === "RESOLVED" && status === "IN_PROGRESS" ? t("ticket.reopen") : t(`moves.${status}`)}
                        </SubmitButton>
                      ))}
                    {ticket.allowedStatuses.includes("RESOLVED") && resolvesToo}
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
              <dl className="fields grid-cols-2 border-t sm:max-lg:grid-cols-4 border-line pt-5">
                <div className="col-span-2">
                  <dt>{t("tickets.requester")}</dt>
                  <dd className="mt-1 flex items-center gap-2.5">
                    <Avatar name={ticket.requester.name} className="size-8 text-xs" />
                    <span className="min-w-0">
                      <bdi className="block font-medium">{ticket.requester.name}</bdi>
                      <span className="block text-sm text-muted">{entityName(ticket.entity, locale)}</span>
                      {isTyped && <span className="block text-sm text-muted">{t("forCaller.typedBy", { name: isolate(author.name) })}</span>}
                    </span>
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt>{t("tickets.assignee")}</dt>
                  <dd className="mt-1 flex items-center gap-2.5">
                    {assignee ? (
                      <>
                        <Avatar name={assignee.name} className="size-8 text-xs" />
                        <bdi className="min-w-0 font-medium">{assignee.name}</bdi>
                      </>
                    ) : (
                      t("tickets.nobody")
                    )}
                  </dd>
                </div>
                {ticket.service && (
                  <div className="col-span-2">
                    <dt>{t("serviceChoice.service")}</dt>
                    <dd className="mt-1 flex items-center gap-2.5">
                      <ServiceIcon icon={ticket.service.icon} className="size-8" />
                      <span className="min-w-0 font-medium">{inLanguage(ticket.service, "name", locale)}</span>
                    </dd>
                  </div>
                )}
                {ticket.neededOn && (
                  <div className="col-span-2">
                    <dt>{t("needed.on")}</dt>
                    <dd>
                      {formatDay(ticket.neededOn, locale)}
                      {isOpen && (
                        // Not a <Link>: it is a file, which the router must neither prefetch nor open as a page
                        <a href={`/${locale}/tickets/${ticket.number}/calendar`} className="mt-1 flex w-fit items-center gap-1.5 text-sm font-semibold text-accent hover:underline print:hidden">
                          <Icon name="calendar" className="size-4" />
                          {t("agenda.download")}
                        </a>
                      )}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>{t("tickets.category")}</dt>
                  <dd>{t(`categories.${ticket.category}`)}</dd>
                </div>
                <div>
                  <dt>{t("tickets.priority")}</dt>
                  <dd>
                    <PriorityBadge priority={ticket.priority} />
                  </dd>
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
              {agents && !agents.ok && <p>{t(`failures.${agents.failure}.title`)}</p>}
              {!isRequester && (!agents || agents.ok) && (
                <ActionForm
                  action={assignTicket.bind(null, ticket.number)}
                  done={t("ticket.assigned")}
                  active={!isClosed}
                  className="flex flex-wrap items-end gap-2 border-t border-line pt-5 print:hidden"
                >
                  {version}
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
              {!isRequester && (
                <ActionForm action={classifyTicket.bind(null, ticket.number)} done={t("workplace.classified")} active={!isClosed} className="print:hidden">
                  {version}
                  <FormDetails summary={t("workplace.classify")} className="text-accent">
                    <div className="mt-2 grid gap-3">
                      <SelectField
                        name="category"
                        label={t("tickets.category")}
                        value={ticket.category}
                        options={categoryValues.map((value) => ({ value, label: t(`categories.${value}`) }))}
                      />
                      <SelectField
                        name="priority"
                        label={t("tickets.priority")}
                        value={ticket.priority}
                        options={priorityValues.map((value) => ({ value, label: t(`priorities.${value}`) }))}
                      />
                      <p className="text-sm text-muted">{t("workplace.classifyHint")}</p>
                      <SubmitButton className="button-secondary w-fit">{t("workplace.classifySubmit")}</SubmitButton>
                    </div>
                  </FormDetails>
                </ActionForm>
              )}
              {!isRequester && (
                <ActionForm action={setNeededDay.bind(null, ticket.number)} done={t("needed.saved")} active={isOpen}>
                  {version}
                  <FormDetails summary={t("needed.correct")} className="text-accent">
                    <div className="mt-2 grid gap-3">
                      <TextField name="neededOn" type="date" label={t("needed.on")} hint={t("needed.correctHint")} value={ticket.neededOn ?? undefined} required={false} {...neededDays()} />
                      <SubmitButton className="button-secondary w-fit">{t("needed.save")}</SubmitButton>
                    </div>
                  </FormDetails>
                </ActionForm>
              )}
            </div>
          </Panel>

          <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
            <h2 className="mb-3 text-lg">{t("ticket.messages")}</h2>
            <MessageList
              messages={[
                // The description is how the conversation begins
                { id: -1, author, fromStaff: isTyped, body: ticket.description, points: [], internal: false, createdAt: ticket.createdAt },
                ...ticket.messages,
              ]}
              events={[
                ...ticket.history.filter(({ type }) => type !== "CREATED"),
                ...ticket.attachments.map((file) => ({
                  type: "FILE" as const,
                  id: file.id,
                  actor: file.author,
                  at: file.createdAt,
                  number: ticket.number,
                  file,
                })),
              ]}
              requesterId={ticket.requester.id}
            />

            {isClosed && <Notice className="mt-6">{t(isRequester ? "ticket.closedForRequester" : "ticket.closed")}</Notice>}
            {me.data.id === ticket.requester.id && (
              <ActionForm
                action={rateTicket.bind(null, ticket.number)}
                done={t("rating.saved")}
                draft="rating"
                active={canRate}
                className="panel mt-6 p-5 print:hidden"
              >
                <h3 className="mb-3 text-lg">{t(ticket.rating ? "rating.yours" : "rating.ask")}</h3>
                <div className="grid gap-4">
                  <RatingField value={ticket.rating ? String(ticket.rating.score) : undefined} />
                  <TextField name="comment" label={t("rating.comment")} value={ticket.rating?.comment ?? undefined} required={false} rows={3} />
                  <div>
                    <SubmitButton className="button-secondary">{t(ticket.rating ? "rating.change" : "rating.submit")}</SubmitButton>
                  </div>
                </div>
              </ActionForm>
            )}
            <div id="reply" className="scroll-mt-20 print:hidden">
              <ActionForm
                action={sendReply.bind(null, ticket.number)}
                done={t("ticket.replySent")}
                draft="reply"
                active={!isClosed}
                className="panel mt-6 p-5"
              >
                <RequestId value={crypto.randomUUID()} />
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-3 text-lg">
                    {/* Again here: the one at the top is out of sight when a reply resolves the ticket */}
                    <JourneyStar status={ticket.status} placed={placed[ticket.status]} className="block size-9 text-accent" />
                    {t("ticket.reply")}
                  </h3>
                  {templates?.ok && templates.data.length > 0 && <ReplyTemplates templates={templates.data} />}
                </div>
                <TextField
                  name="body"
                  label={t("ticket.replyText")}
                  hint={t(isRequester ? "ticket.replyHintRequester" : "ticket.replyHintAgent")}
                  rows={6}
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <SubmitButton name="status" value="">
                    {t(isRequester ? "ticket.sendToUnit" : "ticket.sendToRequester")}
                  </SubmitButton>
                  {!isRequester && version}
                  {!isRequester && isOpen && (
                    <>
                      {ticket.status !== "WAITING" && (
                        <SubmitButton name="status" value="WAITING" className="button-secondary">
                          <StatusIcon status="WAITING" />
                          {t("ticket.sendAndWait")}
                        </SubmitButton>
                      )}
                      <SubmitButton name="status" value="RESOLVED" className="button-secondary">
                        <StatusIcon status="RESOLVED" />
                        {t("ticket.sendAndResolve")}
                      </SubmitButton>
                      {resolvesToo}
                    </>
                  )}
                </div>
              </ActionForm>
            </div>
            {/* Not for requesters: the API gives them no points */}
            {ticket.servicePoints.length > 0 && (
              <ActionForm action={askForPoints.bind(null, ticket.number)} done={t("ask.sent")} draft="ask" active={isOpen} className="panel mt-5 p-5 print:hidden">
                <RequestId value={crypto.randomUUID()} />
                {version}
                <FormDetails summary={t("ask.title")} className="text-accent">
                  <div className="mt-3 grid gap-4">
                    <PointsField points={ticket.servicePoints} />
                    <TextField name="body" label={t("ask.text")} required={false} rows={3} />
                    <SubmitButton className="button-secondary w-fit">{t("ask.send")}</SubmitButton>
                  </div>
                </FormDetails>
              </ActionForm>
            )}
            {/* Again where the work on a ticket ends */}
            {!isRequester && (nextTicket || typeof searchParams.list === "string") && (
              <div className="mt-4 flex justify-end">
                {nextTicket || (
                  <ButtonLink href={ticketsHref(list)} icon="back">
                    {t("ticket.backToList")}
                    <LinkPending />
                  </ButtonLink>
                )}
              </div>
            )}
            {!isRequester && (
              <ActionForm
                action={addNote.bind(null, ticket.number)}
                done={t("ticket.noteSaved")}
                draft="note"
                active={!isClosed}
                className="internal-note mt-5 print:hidden"
              >
                <RequestId value={crypto.randomUUID()} />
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

          <div className="grid min-w-0 content-start gap-6 self-start lg:col-start-2">
            {/* The person who gave it has the form */}
            {ticket.rating && me.data.id !== ticket.requester.id && (
              <Panel title={t("rating.title")}>
                <p className="flex items-center gap-2 font-semibold">
                  <span className="flex text-accent" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <Icon key={score} name="star" className={`size-5 ${score <= ticket.rating!.score ? "fill-current" : "opacity-50"}`} />
                    ))}
                  </span>
                  {t(`rating.scores.${ticket.rating.score as 1}`)}
                </p>
                {ticket.rating.comment && (
                  <p dir="auto" className="user-text mt-2">
                    {ticket.rating.comment}
                  </p>
                )}
                <p className="mt-2 text-sm text-muted">
                  <DateTime value={ticket.rating.at} />
                </p>
              </Panel>
            )}
            {!isRequester && <LinkedTickets ticket={ticket} />}
            <Panel title={t("files.title")} description={!isRequester && t("files.shared")}>
              <Files ticket={ticket} me={me.data} />
            </Panel>
            {!isRequester && (
              <section className="internal-note">
                <h2 className="mb-3 flex items-center gap-2 text-lg text-note">
                  <Icon name="lock" />
                  {t("files.internal")}
                </h2>
                <Files ticket={ticket} me={me.data} internal />
              </section>
            )}
          </div>
        </div>
      </OneFormAtATime>
    </ViewTransition>
  );
}
