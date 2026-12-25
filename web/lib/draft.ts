import type { FormAction } from "./form";

/**
 * What was typed and not sent, in this tab only: it is gone with the tab, at sign-out and when somebody else signs in.
 * Internal notes too. Whoever sits down at a PC where an agent did not sign out reads all notes anyway.
 */
const PREFIX = "draft:";
const TEXTS = "textarea, input:not([type=hidden], [type=radio], [type=checkbox], [type=file])";

type Texts = Record<string, string>;

export function draftKey(person: string, page: string, form: string): string {
  return `${PREFIX}${person} ${page} ${form}`;
}

/** The storage can be full or switched off: then there are no drafts, and the form works as ever. */
function attempt<T>(work: () => T): T | undefined {
  try {
    return work();
  } catch {
    return undefined;
  }
}

function texts(form: HTMLFormElement, of: "value" | "defaultValue"): Texts {
  return Object.fromEntries([...form.querySelectorAll<HTMLInputElement>(TEXTS)].map((field) => [field.name, field[of]]));
}

function save(key: string, values: object) {
  attempt(() => sessionStorage.setItem(key, JSON.stringify(values)));
}

/** While somebody types. `page` is what the page came with, see `pageTexts`. */
export function keepDraft(key: string, form: HTMLFormElement, page: Texts) {
  const isTyped = Object.entries(texts(form, "value")).some(([name, text]) => text !== (page[name] ?? ""));
  if (isTyped) save(key, entries(new FormData(form)));
  else eraseDraft(key);
}

export function pageTexts(form: HTMLFormElement): Texts {
  return texts(form, "defaultValue");
}

/** What the form should start with, if that is not what the page says already. A form that is hidden does not exist yet. */
export function readDraft(key: string, form?: HTMLFormElement | null): Texts | undefined {
  const draft = attempt((): Texts | null => JSON.parse(sessionStorage.getItem(key) ?? "null"));
  if (!draft) return undefined;
  if (!form) return draft;
  if (Object.entries(pageTexts(form)).every(([name, text]) => (draft[name] ?? "") === text)) return undefined;
  const service = form.elements.namedItem("serviceId");
  if (service instanceof HTMLSelectElement && service.value !== draft.serviceId) {
    // Another service was chosen since. It brings its own category and priority.
    for (const name of ["serviceId", "category", "priority"]) delete draft[name];
  }
  return draft;
}

export function eraseDraft(key: string) {
  attempt(() => sessionStorage.removeItem(key));
}

/** All of them, or all but those of one person. */
export function eraseDrafts(person?: string) {
  attempt(() => {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(PREFIX) && !(person && key.startsWith(PREFIX + person))) sessionStorage.removeItem(key);
    }
  });
}

/** The draft goes when the form was accepted, and stays with everything else. */
export function keepingDraft(key: string | undefined, action: FormAction): FormAction {
  if (!key) return action;
  return async (previous, form) => {
    try {
      const state = await action(previous, form);
      if (state.done || state.created) eraseDraft(key);
      else save(key, { ...entries(form), ...state.values });
      return state;
    } catch (redirect) {
      // The only thing that keepingText lets through, and only a success leads to another page
      eraseDraft(key);
      throw redirect;
    }
  };
}

function entries(form: FormData): Texts {
  return Object.fromEntries([...form].filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}
