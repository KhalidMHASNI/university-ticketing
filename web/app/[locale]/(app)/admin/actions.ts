"use server";

import { type FormState, isUuid, readForm, rejected } from "@/lib/form";
import { submit } from "@/lib/submit";

/** Creates an entity, or changes it when `id` is given. */
export async function saveEntity(id: string | null, previous: FormState, form: FormData): Promise<FormState> {
  const { values, errors, valid } = readForm(form, { nameFr: 150, nameAr: 150, nameEn: 150 });
  if (!valid) return { attempt: previous.attempt + 1, errors, values };
  if (id === null) return submit(previous, values, "/api/entities", { method: "POST", body: values });
  if (!isUuid(id)) return rejected(previous);
  return submit(previous, values, `/api/entities/${id}`, { method: "PUT", body: values });
}

export async function setUserEntity(userId: string, previous: FormState, form: FormData): Promise<FormState> {
  const entityId = form.get("entityId");
  if (!isUuid(userId) || typeof entityId !== "string" || (entityId !== "" && !isUuid(entityId))) return rejected(previous);
  return submit(previous, { entityId }, `/api/users/${userId}/entity`, {
    method: "PUT",
    body: { entityId: entityId || null },
  });
}
