"use server";

import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { api, type Status, type TicketDetail } from "@/lib/api";
import { categoryValues, priorityValues, statusValues } from "@/lib/api-schema";
import { type FormState, isTicketNumber, isUuid, readForm, rejected } from "@/lib/form";
import { submit } from "@/lib/submit";

const TEXT_LENGTH = 5000;

export async function createTicket(previous: FormState, form: FormData): Promise<FormState> {
  const { values, errors, valid } = readForm(form, {
    category: categoryValues,
    priority: priorityValues,
    subject: 150,
    description: TEXT_LENGTH,
  });
  const attempt = previous.attempt + 1;
  if (!valid) return { attempt, errors, values };
  const result = await api<TicketDetail>("/api/tickets", { method: "POST", body: values });
  if (!result.ok) return { attempt, failure: result.failure, errors: {}, values };
  return redirect({ href: `/tickets/${result.data.number}`, locale: await getLocale() });
}

// A reply and a note are two actions, not one with a switch that could be in the wrong position

export async function sendReply(number: number, previous: FormState, form: FormData): Promise<FormState> {
  return addMessage(number, false, previous, form);
}

export async function addNote(number: number, previous: FormState, form: FormData): Promise<FormState> {
  return addMessage(number, true, previous, form);
}

async function addMessage(number: number, internal: boolean, previous: FormState, form: FormData): Promise<FormState> {
  const { values, errors, valid } = readForm(form, { body: TEXT_LENGTH });
  if (!valid) return { attempt: previous.attempt + 1, errors, values };
  return update(number, "messages", previous, values, { method: "POST", body: { body: values.body, internal } });
}

export async function moveTicket(number: number, previous: FormState, form: FormData): Promise<FormState> {
  const status = String(form.get("status"));
  if (!statusValues.includes(status as Status)) return rejected(previous);
  return update(number, "status", previous, {}, { method: "PUT", body: { status } });
}

export async function assignTicket(number: number, previous: FormState, form: FormData): Promise<FormState> {
  // "take" is the button for oneself; the list says who otherwise, and its empty value nobody
  const assigneeId = form.get("take") ?? form.get("assigneeId");
  if (typeof assigneeId !== "string" || (assigneeId !== "" && !isUuid(assigneeId))) return rejected(previous);
  return update(number, "assignee", previous, { assigneeId }, { method: "PUT", body: { assigneeId: assigneeId || null } });
}

function update(
  number: number,
  part: "messages" | "status" | "assignee",
  previous: FormState,
  values: FormState["values"],
  init: Parameters<typeof submit>[3],
): Promise<FormState> | FormState {
  // The number comes from the browser too
  if (!isTicketNumber(String(number))) return rejected(previous);
  return submit(previous, values, `/api/tickets/${number}/${part}`, init);
}
