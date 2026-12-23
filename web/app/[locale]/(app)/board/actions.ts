"use server";

import type { Status } from "@/lib/api";
import { statusValues } from "@/lib/api-schema";
import { type FormState, isTicketNumber, rejected } from "@/lib/form";
import { submit } from "@/lib/submit";

/** With the version of the card, so that a ticket somebody else changed is not moved. The answer says which move it is about. */
export async function moveCard(previous: FormState, form: FormData): Promise<FormState> {
  const number = String(form.get("number"));
  const status = String(form.get("status"));
  const version = String(form.get("version"));
  const values = { number, status };
  if (!isTicketNumber(number) || !statusValues.includes(status as Status) || !/^\d{1,9}$/.test(version)) {
    return { ...rejected(previous), values };
  }
  const answer = await submit(previous, values, `/api/tickets/${number}/status`, {
    method: "PUT",
    body: { status, version: Number(version) },
  });
  return { ...answer, values };
}
