import { unstable_rethrow } from "next/navigation";
import type { Failure } from "./api";

export type FormAction = (previous: FormState, form: FormData) => Promise<FormState>;

/** `text` is for what only one form checks: its action writes the message itself. */
export type FieldError = { key: "required" | "tooLong"; max?: number } | { text: string };

/** What a form's server action gives back to the form. */
export interface FormState {
  /** Goes up with every submission, so that the form notices a second identical answer */
  attempt: number;
  done?: boolean;
  failure?: Failure;
  /** Said instead of the general words for the failure */
  message?: string;
  errors: Record<string, FieldError | undefined>;
  /** The number of a ticket that was opened, for a form that has more to do before it leaves the page */
  created?: number;
  /** What was typed, to fill the form again after a problem */
  values: Record<string, string | undefined>;
}

/** Before the French text of a point, in the name of its box: each has its own, so that a draft keeps all of them. */
export const POINT = "point ";

export const emptyForm: FormState = { attempt: 0, errors: {}, values: {} };

/** For ids and choices that the pages never send: somebody changed the request. */
export function rejected(previous: FormState): FormState {
  return { attempt: previous.attempt + 1, failure: "invalid", errors: {}, values: {} };
}

/** For the browser: a request that never gets through, or a page older than the server, must not cost the typed text. */
export function keepingText(action: FormAction): FormAction {
  return async (previous, form) => {
    try {
      return await action(previous, form);
    } catch (error) {
      unstable_rethrow(error);
      const values = Object.fromEntries([...form].map(([name, value]) => [name, String(value)]));
      return { attempt: previous.attempt + 1, failure: "unavailable", errors: {}, values };
    }
  };
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

/** 15 digits: the most that a JavaScript number holds exactly. */
export function isTicketNumber(value: string): boolean {
  return /^[1-9]\d{0,14}$/.test(value);
}

const MOST_NUMBERS = 100;

/** "12, 15 n°18": the numbers in a text, or null when there is anything else in it. */
export function ticketNumbers(text: string): number[] | null {
  const parts = text.split(/[\s,;،؛]+/).map((part) => part.replace(/^(n°|#)/i, "")).filter(Boolean);
  const numbers = new Set(parts.map(Number));
  return parts.length > 0 && parts.every(isTicketNumber) && numbers.size <= MOST_NUMBERS ? [...numbers] : null;
}

/** Reads and checks fields: a number is the longest text allowed, an array lists the values allowed. */
export function readForm<Name extends string>(
  form: FormData,
  rules: Record<Name, number | readonly string[]>,
  optional: readonly NoInfer<Name>[] = [],
) {
  const values = {} as Record<Name, string>;
  const errors: Partial<Record<Name, FieldError>> = {};
  for (const name of Object.keys(rules) as Name[]) {
    const rule = rules[name];
    // Browsers send line breaks as two characters, which would count against the limit
    const value = String(form.get(name) ?? "").replaceAll("\r\n", "\n").trim();
    values[name] = value;
    if (value === "" && optional.includes(name)) continue;
    if (value === "" || (typeof rule !== "number" && !rule.includes(value))) errors[name] = { key: "required" };
    else if (typeof rule === "number" && value.length > rule) errors[name] = { key: "tooLong", max: rule };
  }
  return { values, errors, valid: Object.keys(errors).length === 0 };
}
