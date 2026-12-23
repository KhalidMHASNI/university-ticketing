"use server";

import { type FormState, isTicketNumber, rejected } from "@/lib/form";
import { submit } from "@/lib/submit";

/** `id`: the number of a notification, or "all". The API only touches the caller's own. */
export async function markRead(previous: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id"));
  if (id !== "all" && !isTicketNumber(id)) return rejected(previous);
  return submit(previous, {}, "/api/notifications/read", { method: "POST", body: { ids: id === "all" ? null : [Number(id)] } });
}
