"use server";

import { getLocale, getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { redirect } from "@/i18n/navigation";
import { api, type Message, type Refusal, type Status, type TicketDetail } from "@/lib/api";
import { categoryValues, languageValues, priorityValues, statusValues } from "@/lib/api-schema";
import { type FormState, isTicketNumber, isUuid, POINT, readForm, rejected, ticketNumbers } from "@/lib/form";
import { canBeNeeded } from "@/lib/needed";
import { submit } from "@/lib/submit";

const TEXT_LENGTH = 5000;
const DATE_LENGTH = 10;
const scoreValues = ["1", "2", "3", "4", "5"];

export async function createTicket(previous: FormState, form: FormData): Promise<FormState> {
  const state = await openTicket(previous, form);
  if (!state.created) return state;
  return redirect({ href: `/tickets/${state.created}`, locale: await getLocale() });
}

/** Stays on the page, which still has files to send to the new ticket. */
export async function openTicket(previous: FormState, form: FormData): Promise<FormState> {
  const { values, errors, valid } = readForm(
    form,
    { requestId: 36, serviceId: 36, category: categoryValues, priority: priorityValues, subject: 150, description: TEXT_LENGTH, neededOn: DATE_LENGTH },
    ["requestId", "serviceId", "neededOn"],
  );
  const attempt = previous.attempt + 1;
  const isPossible = values.neededOn === "" || canBeNeeded(values.neededOn);
  if (!isPossible) errors.neededOn = { text: (await getTranslations("needed"))("invalid") };
  if (!valid || !isPossible) return { attempt, errors, values };
  // An agent opens it for somebody else. The API refuses that to requesters.
  const requesterId = form.get("requesterId");
  if (requesterId !== null && !isUuid(String(requesterId))) return rejected(previous);
  const path = requesterId === null ? "/api/tickets" : `/api/requesters/${String(requesterId)}/tickets`;
  const result = await api<TicketDetail>(path, { method: "POST", body: { ...values, requestId: values.requestId || null, serviceId: values.serviceId || null, neededOn: values.neededOn || null } });
  if (!result.ok) {
    // The rest was checked above, so it is the service that is no longer offered
    const gone = result.failure === "invalid" && values.serviceId !== "";
    const t = await getTranslations("serviceChoice");
    const message = result.failure === "unavailable" ? (await getTranslations("newTicket"))("sendAgain") : undefined;
    return { attempt, failure: result.failure, message, errors: gone ? { serviceId: { text: t("goneText") } } : {}, values };
  }
  const { number, subject, description, neededOn } = result.data;
  if (subject !== values.subject || description !== values.description || (neededOn ?? "") !== values.neededOn) {
    // An earlier attempt got through after all, and the text or the day was changed since. With a new id it can still be sent.
    const t = await getTranslations("newTicket");
    const message = t("alreadyOpened", { number: String(number) });
    return { attempt, failure: "conflict", message, errors: {}, values: { ...values, requestId: crypto.randomUUID() } };
  }
  return { attempt, created: number, errors: {}, values };
}

/** "I have the same problem", on an announcement. Whoever has a ticket about it already gets to that one. */
export async function reportProblem(announcementId: string, previous: FormState): Promise<FormState> {
  if (!isUuid(announcementId)) return rejected(previous);
  const locale = await getLocale();
  const languages = { fr: "FR", ar: "AR", en: "EN" } as const;
  const result = await api<TicketDetail>(`/api/announcements/${announcementId}/tickets`, { method: "POST", body: { language: languages[locale] } });
  // The announcements belong to the layout, which a redirect alone would leave as it is
  refresh();
  if (result.ok) return redirect({ href: `/tickets/${result.data.number}`, locale });
  const over = result.failure === "conflict" || result.failure === "notFound";
  const message = over ? (await getTranslations("ui.announcements"))("over") : undefined;
  return { attempt: previous.attempt + 1, failure: result.failure, message, errors: {}, values: {} };
}

// A reply and a note are two actions, not one with a switch that could be in the wrong position

export async function sendReply(number: number, previous: FormState, form: FormData): Promise<FormState> {
  // The button says what comes with the reply: nothing, the wait for an answer, or the end of the work
  const status = String(form.get("status") ?? "");
  if (status !== "" && status !== "WAITING" && status !== "RESOLVED") return rejected(previous);
  return addMessage(number, false, previous, form, status ? { status, version: seenVersion(form) } : {});
}

export async function addNote(number: number, previous: FormState, form: FormData): Promise<FormState> {
  return addMessage(number, true, previous, form);
}

/** Asks for what is missing and waits for it, in one step. A text may come along, but does not have to. */
export async function askForPoints(number: number, previous: FormState, form: FormData): Promise<FormState> {
  const points = [...form.keys()].filter((name) => name.startsWith(POINT)).map((name) => name.slice(POINT.length));
  return addMessage(number, false, previous, form, { status: "WAITING", version: seenVersion(form) }, points);
}

async function addMessage(number: number, internal: boolean, previous: FormState, form: FormData, move: { status?: Status; version?: number } = {}, points?: string[]): Promise<FormState> {
  const read = readForm(form, { requestId: 36, body: TEXT_LENGTH }, points ? ["requestId", "body"] : ["requestId"]);
  const ticks = Object.fromEntries((points ?? []).map((point) => [POINT + point, "on"]));
  const values: FormState["values"] & typeof read.values = { ...ticks, ...read.values };
  const { errors, valid } = read;
  const attempt = previous.attempt + 1;
  if (points?.length === 0) return { attempt, errors: { ...errors, points: { text: (await getTranslations("ask"))("none") } }, values };
  if (!valid) return { attempt, errors, values };
  if (!isTicketNumber(String(number))) return rejected(previous);
  const result = await api<TicketDetail>(`/api/tickets/${number}/messages`, {
    method: "POST",
    body: { requestId: values.requestId || null, body: values.body, internal, points, ...move },
  });
  if (result.ok || result.failure === "conflict") refresh();
  const t = await getTranslations("ticket");
  if (!result.ok) {
    return { attempt, failure: result.failure, message: result.failure === "unavailable" ? t("sendAgain") : undefined, errors: {}, values };
  }
  // Two ways to see that an earlier attempt got through after all, and that something was changed since
  const ticket = result.data;
  const again = (message: string, body: string): FormState => ({ attempt, failure: "conflict", message, errors: {}, values: { ...ticks, body, requestId: crypto.randomUUID() } });
  const isThis = (message: Message) =>
    message.internal === internal && message.body === values.body && (points ?? []).every((point) => message.points.some(({ textFr }) => textFr === point));
  if (!ticket.messages.some(isThis)) return again(t("alreadySent"), values.body);
  if (move.status && ticket.status !== move.status) return again(t("alreadySentOnly"), "");
  return { attempt, done: true, errors: {}, values: {} };
}

export async function proposeArticle(number: number, previous: FormState, form: FormData): Promise<FormState> {
  const { values, errors, valid } = readForm(form, { language: languageValues, title: 150, body: 10_000 });
  if (!valid) return { attempt: previous.attempt + 1, errors, values };
  const state = await submit(previous, values, `/api/tickets/${number}/article-proposal`, { method: "POST", body: values });
  // The rest was checked above
  if (state.failure !== "invalid") return state;
  return { ...state, message: (await getTranslations("proposal"))("personal") };
}

export async function moveTicket(number: number, previous: FormState, form: FormData): Promise<FormState> {
  const status = String(form.get("status"));
  if (!statusValues.includes(status as Status)) return rejected(previous);
  return update(number, "status", previous, {}, { method: "PUT", body: { status, version: seenVersion(form) } });
}

export async function assignTicket(number: number, previous: FormState, form: FormData): Promise<FormState> {
  // "take" is the button for oneself; the list says who otherwise, and its empty value nobody
  const assigneeId = form.get("take") ?? form.get("assigneeId");
  if (typeof assigneeId !== "string" || (assigneeId !== "" && !isUuid(assigneeId))) return rejected(previous);
  return update(number, "assignee", previous, { assigneeId }, { method: "PUT", body: { assigneeId: assigneeId || null, version: seenVersion(form) } });
}

export async function classifyTicket(number: number, previous: FormState, form: FormData): Promise<FormState> {
  const { values, valid } = readForm(form, { category: categoryValues, priority: priorityValues });
  if (!valid) return rejected(previous);
  return update(number, "classification", previous, values, { method: "PUT", body: { ...values, version: seenVersion(form) } });
}

/** An empty day takes it away. The API decides whether the day is possible: one that has passed may stay as it is. */
export async function setNeededDay(number: number, previous: FormState, form: FormData): Promise<FormState> {
  const { values, valid } = readForm(form, { neededOn: DATE_LENGTH }, ["neededOn"]);
  if (!valid || !form.has("neededOn")) return rejected(previous);
  const state = await update(number, "needed-on", previous, values, { method: "PUT", body: { neededOn: values.neededOn || null, version: seenVersion(form) } });
  if (state.failure !== "invalid") return state;
  // A day that is possible is refused for one reason only
  const reason = canBeNeeded(values.neededOn) ? "overdue" : "invalid";
  return { ...state, failure: undefined, errors: { neededOn: { text: (await getTranslations("needed"))(reason) } } };
}

export async function rateTicket(number: number, previous: FormState, form: FormData): Promise<FormState> {
  const { values, errors, valid } = readForm(form, { score: scoreValues, comment: 1000 }, ["comment"]);
  if (!valid) return { attempt: previous.attempt + 1, errors, values };
  return update(number, "rating", previous, values, {
    method: "PUT",
    body: { score: Number(values.score), comment: values.comment || null },
  });
}

export async function deleteFile(number: number, previous: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id"));
  if (!isUuid(id)) return rejected(previous);
  return update(number, `attachments/${id}`, previous, {}, { method: "DELETE" });
}

/** All of them or none: the field then says which ones are in the way. */
export async function linkTickets(number: number, previous: FormState, form: FormData): Promise<FormState> {
  if (!isTicketNumber(String(number))) return rejected(previous);
  const typed = String(form.get("numbers") ?? "").trim();
  const values = { numbers: typed };
  const attempt = previous.attempt + 1;
  const t = await getTranslations("linked");
  const numbers = ticketNumbers(typed);
  if (!numbers) return { attempt, errors: { numbers: { text: t("numbersInvalid") } }, values };

  const result = await api(`/api/tickets/${number}/linked`, { method: "POST", body: { numbers } });
  if (result.ok) {
    refresh();
    return { attempt, done: true, errors: {}, values: {} };
  }
  if (!result.refused?.length) return { attempt, failure: result.failure, errors: {}, values };
  const reasons = Map.groupBy(result.refused, ({ reason }: Refusal) => reason);
  const text = [...reasons].map(([reason, refused]) => t(`refused.${reason}`, { numbers: refused.map((one) => one.number).join(", ") }));
  return { attempt, errors: { numbers: { text: text.join(" ") } }, values };
}

/** From the page of either ticket: the button says which one leaves its main ticket. */
export async function unlinkTicket(previous: FormState, form: FormData): Promise<FormState> {
  const number = String(form.get("ticket"));
  if (!isTicketNumber(number)) return rejected(previous);
  return submit(previous, {}, `/api/tickets/${number}/main`, { method: "DELETE" });
}

/** After files were sent, which goes past the server actions. */
export async function showChanges() {
  refresh();
}

/** The state that was on the page: the API refuses a change that was decided on an older one. */
function seenVersion(form: FormData): number | undefined {
  const version = form.get("version");
  return typeof version === "string" && /^\d{1,9}$/.test(version) ? Number(version) : undefined;
}

function update(
  number: number,
  part: "status" | "assignee" | "classification" | "needed-on" | "rating" | `attachments/${string}`,
  previous: FormState,
  values: FormState["values"],
  init: Parameters<typeof submit>[3],
): Promise<FormState> | FormState {
  // The number comes from the browser too
  if (!isTicketNumber(String(number))) return rejected(previous);
  return submit(previous, values, `/api/tickets/${number}/${part}`, init);
}
