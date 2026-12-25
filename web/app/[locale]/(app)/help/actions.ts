"use server";

import { type FormState, isUuid, rejected } from "@/lib/form";
import { submit } from "@/lib/submit";

export async function judgeArticle(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const helpful = form.get("helpful");
  if (!isUuid(id) || (helpful !== "true" && helpful !== "false")) return rejected(previous);
  return submit(previous, {}, `/api/articles/${id}/feedback`, { method: "PUT", body: { helpful: helpful === "true" } });
}
