import "server-only";
import { refresh } from "next/cache";
import { api, type Write } from "./api";
import type { FormState } from "./form";

/** Sends a form to the API, then shows the current state of the page if it changed. */
export async function submit(
  previous: FormState,
  values: FormState["values"],
  path: string,
  init: Write,
): Promise<FormState> {
  const attempt = previous.attempt + 1;
  const result = await api(path, init);
  if (result.ok || result.failure === "conflict") refresh();
  if (result.ok) return { attempt, done: true, errors: {}, values: {} };
  return { attempt, failure: result.failure, errors: {}, values };
}
