"use client";

import { useLocale, useTranslations } from "next-intl";
import { createContext, Fragment, type ReactNode, type SubmitEvent, useActionState, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { useDraftKey } from "@/components/drafts";
import { Icon } from "@/components/ui/icon";
import { Notice } from "@/components/ui/notice";
import { usePathname } from "@/i18n/navigation";
import { eraseDraft, keepDraft, keepingDraft, pageTexts, readDraft } from "@/lib/draft";
import { emptyForm, type FormAction, type FormState, keepingText } from "@/lib/form";

/** The browser sends a date without its time as an empty one, so this stops before the end of a period gets lost. */
function stopAtHalfFilledField(event: SubmitEvent<HTMLFormElement>, message: string) {
  const field = [...event.currentTarget.elements].find((field) => field instanceof HTMLInputElement && field.validity.badInput);
  if (!(field instanceof HTMLInputElement)) return;
  event.preventDefault();
  field.setCustomValidity(message);
  field.reportValidity();
  field.addEventListener("input", () => field.setCustomValidity(""), { once: true });
}

/** The attempt that fields see while they show a draft */
const RESTORED = -1;

const FormContext = createContext<FormState>(emptyForm);

const HoldContext = createContext<{ sending: boolean; setSending: (sending: boolean) => void } | null>(null);

/**
 * For a page with several forms about one thing: while one is sending, the others wait. A form sent in between would
 * carry the old version, and its user be told that somebody else changed the ticket.
 */
export function OneFormAtATime({ children }: { children: ReactNode }) {
  const [sending, setSending] = useState(false);
  const value = useMemo(() => ({ sending, setSending }), [sending]);
  return <HoldContext value={value}>{children}</HoldContext>;
}

interface ActionFormProps {
  action: FormAction;
  /** Said after a success that stays on the page */
  done?: string;
  /** An inactive form is hidden, unless it still holds something that was typed and not sent */
  active?: boolean;
  /** Keeps what was typed until it is sent, under this name on this page */
  draft?: string;
  className?: string;
  children: ReactNode;
}

/** A form for a server action. It tells the outcome, and after a problem keeps what was typed. */
export function ActionForm({ action, done, active = true, draft, className, children }: ActionFormProps) {
  const t = useTranslations("form");
  const locale = useLocale();
  const pathname = usePathname();
  // On the server the action itself, which is what makes the form work without JavaScript
  const key = useDraftKey(draft);
  const [state, dispatch, pending] = useActionState(typeof window === "undefined" ? action : keepingDraft(key, keepingText(action)), emptyForm);
  const outcome = useRef<HTMLDivElement>(null);
  // The attempt during which something was typed: a new attempt means that it was sent
  const [typedIn, setTypedIn] = useState<number>();
  const page = useRef<Record<string, string>>({});
  const [restored, setRestored] = useState<Record<string, string>>();
  const [version, setVersion] = useState(0);
  const isRestored = restored !== undefined && state.attempt === 0;

  const setSending = useContext(HoldContext)?.setSending;
  useEffect(() => {
    if (!pending || !setSending) return;
    setSending(true);
    return () => setSending(false);
  }, [pending, setSending]);

  useEffect(() => {
    if (state.attempt === 0) return;
    // What the page came with is no longer what is saved
    if (state.done) page.current = {};
    const invalidField = outcome.current?.closest("form")?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (invalidField ?? outcome.current)?.focus();
  }, [state]);

  useEffect(() => {
    if (!key) return;
    const form = outcome.current?.closest("form");
    if (form) page.current = pageTexts(form);
    // Not before: the server knows no draft, and the first picture has to be the same as its page
    const draft = readDraft(key, form);
    setRestored(draft);
    if (draft) setVersion((version) => version + 1);
  }, [key]);

  useEffect(() => {
    // The previews in the administration listen to the document
    if (restored) document.dispatchEvent(new Event("input"));
  }, [restored]);

  function typing(form: HTMLFormElement) {
    setTypedIn(state.attempt);
    if (key) keepDraft(key, form, page.current);
  }

  function discard() {
    eraseDraft(key!);
    setRestored(undefined);
    setTypedIn(undefined);
    setVersion(version + 1);
    outcome.current?.focus();
  }

  if (!active && !state.failure && !isRestored && typedIn !== state.attempt) return null;
  return (
    // noValidate: the browser's own messages are in its language, not in the page's
    <form
      action={dispatch}
      onInput={(event) => typing(event.currentTarget)}
      // Later than the above: a choice can have filled other fields
      onChange={(event) => typing(event.currentTarget)}
      onSubmit={(event) => stopAtHalfFilledField(event, t("incomplete"))}
      noValidate
      className={className}
    >
      <div ref={outcome} tabIndex={-1} role={state.failure ? "alert" : "status"} className="basis-full rounded-md empty:absolute">
        {state.failure && (
          <Notice tone="danger" className="mb-3">
            {state.message ?? t(`failures.${state.failure}`)}
            {state.failure === "unauthorized" && (
              <a href={`/${locale}?${new URLSearchParams({ next: pathname })}`} target="_blank" className="block w-fit font-semibold underline">
                {t("signIn")}
              </a>
            )}
          </Notice>
        )}
        {state.done && done && (
          <Notice tone="success" className="mb-3 animate-rise">
            {done}
          </Notice>
        )}
        {isRestored && (
          <Notice className="mb-3">
            {t("restored")}{" "}
            <button type="button" onClick={discard} className="font-semibold underline">
              {t("discard")}
            </button>
          </Notice>
        )}
      </div>
      <FormContext value={isRestored ? { attempt: RESTORED, errors: {}, values: restored } : state}>
        {/* key: a field only takes over another first value when it is new */}
        <Fragment key={version}>{children}</Fragment>
      </FormContext>
    </form>
  );
}

/** Folded away at first, and open once there is an outcome or a draft: without JavaScript an error in it would stay hidden. */
export function FormDetails({ summary, className = "", children }: { summary: string; className?: string; children: ReactNode }) {
  const { attempt } = useContext(FormContext);
  return (
    <details open={attempt !== 0} className="group">
      <summary className={`flex w-fit list-none items-center gap-1.5 rounded-sm py-1 text-sm font-semibold ${className}`}>
        {/* Two icons: a turned one would turn the wrong way in Arabic */}
        <Icon name="next" className="size-4 group-open:hidden" />
        <Icon name="down" className="hidden size-4 group-open:block" />
        <span className="min-w-0">{summary}</span>
      </summary>
      {children}
    </details>
  );
}

/**
 * Stays the same until the form is accepted, so that the API does the work once however often it is sent.
 * Made by the server with the page, for browsers without JavaScript.
 */
export function RequestId({ value }: { value: string }) {
  const { attempt, values } = useContext(FormContext);
  const [own, setOwn] = useState(value);
  // Going back shows the page as it came, with an id that was used. Browsers only have this function over https.
  // Not before this effect: the first picture has to be the same as the page of the server
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setOwn(crypto.randomUUID?.() ?? value), [attempt, value]);
  return <input type="hidden" name="requestId" value={values.requestId || own} />;
}

/** For fields that have to know what became of the form */
export function useOutcome(): FormState {
  return useContext(FormContext);
}

/** For a field of another kind: see components/ticket/rating-field.tsx */
export function useField(name: string, hint?: string) {
  const t = useTranslations("form");
  const { attempt, errors, values } = useContext(FormContext);
  const id = useId();
  const error = errors[name];
  return {
    attempt,
    typed: values[name],
    attributes: {
      id,
      name,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error || hint ? `${id}-help` : undefined,
    },
    help: (error || hint) && (
      <p id={`${id}-help`} className="mb-1.5 text-sm text-muted">
        {hint}{" "}
        {error && (
          <strong className="block font-semibold text-danger">{"text" in error ? error.text : t(error.key, { max: error.max ?? 0, n: String(error.max) })}</strong>
        )}
      </p>
    ),
  };
}

interface TextFieldProps {
  name: string;
  label: ReactNode;
  hint?: string;
  value?: string;
  rows?: number;
  lang?: string;
  /** Text goes in the direction of what is typed, unless this says otherwise */
  dir?: "ltr" | "rtl" | "auto";
  type?: "text" | "number" | "datetime-local" | "date" | "time";
  /** What the browser offers to choose from, for a date */
  min?: string;
  max?: string;
  required?: boolean;
  /** For a label that is already shown for several fields together */
  labelHidden?: boolean;
}

export function TextField({ name, label, hint, value, rows, type, min, max, dir = "auto", required = true, labelHidden, lang }: TextFieldProps) {
  const { typed, attributes, help } = useField(name, hint);
  // React empties the form when the answer arrives, together with anything typed in the meantime
  const { pending } = useFormStatus();
  const Control = rows ? "textarea" : "input";
  return (
    <div>
      <label htmlFor={attributes.id} className={labelHidden ? "sr-only" : "mb-1 block text-sm font-semibold"}>
        {label}
      </label>
      {help}
      <Control {...attributes} rows={rows} type={type} min={min} max={max} lang={lang} dir={dir} required={required} readOnly={pending} defaultValue={typed ?? value} className="field" />
    </div>
  );
}

/**
 * The version of what the form edits. It stays the one that the fields were filled from until the API has refused it: only
 * then does the administrator know that saving again replaces what somebody else wrote.
 */
export function VersionField({ version }: { version: number }) {
  const { attempt, done, failure, values } = useOutcome();
  const told = done || failure === "conflict" || values.version === undefined;
  const [shown, setShown] = useState({ version: told ? version : Number(values.version), attempt });
  if (shown.attempt !== attempt) setShown({ version: told ? version : shown.version, attempt });
  return <input type="hidden" name="version" value={shown.version} />;
}

interface SelectFieldProps {
  name: string;
  label: string;
  /** For a label that the column of a table already shows */
  labelHidden?: boolean;
  value?: string;
  required?: boolean;
  options: { value: string; label: string }[];
}

export function SelectField({ name, label, labelHidden, value = "", required, options }: SelectFieldProps) {
  const { attempt, typed = value, attributes, help } = useField(name);
  return (
    <div className="min-w-0 grow basis-40">
      <label htmlFor={attributes.id} className={labelHidden ? "sr-only" : "mb-1 block text-sm font-semibold"}>
        {label}
      </label>
      {help}
      {/* key: React resets the form after an action, and a <select> goes back to its very first value otherwise */}
      <select key={`${attempt} ${value}`} {...attributes} required={required} defaultValue={typed} className="field">
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface SubmitButtonProps {
  name?: string;
  value?: string;
  title?: string;
  className?: string;
  children: ReactNode;
}

export function SubmitButton({ className = "button", children, ...props }: SubmitButtonProps) {
  const { pending, data } = useFormStatus();
  const hold = useContext(HoldContext);
  // Of several buttons, the one that was used
  const busy = pending && (!props.name || data.get(props.name) === props.value);
  return (
    <button {...props} disabled={pending || hold?.sending} className={className}>
      {busy && <span aria-hidden="true" className="size-3.5 animate-spin rounded-full border-2 border-current border-e-transparent" />}
      {children}
    </button>
  );
}
