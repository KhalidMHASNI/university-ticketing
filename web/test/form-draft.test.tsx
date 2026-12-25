// @vitest-environment happy-dom
import { NextIntlClientProvider } from "next-intl";
import { redirect } from "next/navigation";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Drafts, SignOutForm } from "@/components/drafts";
import { ActionForm, FormDetails, RequestId, SelectField, SubmitButton, TextField } from "@/components/form";
import type { FormAction, FormState } from "@/lib/form";
import messages from "@/messages/en.json";

const { page } = vi.hoisted(() => ({ page: { path: "/en/tickets/7" } }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  usePathname: () => page.path,
  useParams: () => ({ locale: "en" }),
  useRouter: () => ({}),
}));
vi.mock("@/app/actions", () => ({ signOutEverywhere: async () => {} }));

const words = messages.form;
let root: Root | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  sessionStorage.clear();
  page.path = "/en/tickets/7";
});
afterEach(async () => leave());

/** A new visit: what was in the page is gone. */
async function open(form: ReactNode, person: string | undefined = "a") {
  await leave();
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () =>
    root!.render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <Drafts person={person}>{form}</Drafts>
      </NextIntlClientProvider>,
    ),
  );
}

async function leave() {
  await act(async () => root?.unmount());
  root = undefined;
  document.body.replaceChildren();
}

const field = (name: string) => document.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
const text = () => document.body.textContent;

async function type(name: string, value: string) {
  await act(async () => {
    const input = field(name);
    // Past React, as a browser does it
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function press(label: string) {
  const button = [...document.querySelectorAll("button")].find(({ textContent }) => textContent === label)!;
  await act(async () => button.click());
}

const answers = (state: Partial<FormState>) =>
  vi.fn<FormAction>(async (previous, form) => ({
    attempt: previous.attempt + 1,
    errors: {},
    values: state.done ? {} : { body: String(form.get("body")) },
    ...state,
  }));

const reply = (action: FormAction, props: { active?: boolean; draft?: string } = {}) => (
  <ActionForm action={action} done="Sent" draft="reply" {...props}>
    <TextField name="body" label="Reply" rows={3} />
    <SubmitButton>Send</SubmitButton>
  </ActionForm>
);

test("a success is said, takes the focus and empties the form", async () => {
  const action = answers({ done: true });
  await open(reply(action));
  await type("body", "hello");
  await press("Send");
  expect(action.mock.calls[0]?.[1].get("body")).toBe("hello");
  expect(document.activeElement?.textContent).toBe("Sent");
  expect(document.activeElement?.getAttribute("role")).toBe("status");
  expect(field("body").value).toBe("");
});

test("a problem keeps the text; the focus goes to the wrong field, or to the message without one", async () => {
  await open(reply(answers({ errors: { body: { key: "tooLong", max: 5 } } })));
  await type("body", "too long");
  await press("Send");
  expect(document.activeElement).toBe(field("body"));
  expect(field("body").getAttribute("aria-invalid")).toBe("true");
  expect(field("body").value).toBe("too long");

  await open(reply(() => Promise.reject(new TypeError("Failed to fetch"))));
  await type("body", "hello");
  await press("Send");
  expect(document.activeElement?.getAttribute("role")).toBe("alert");
  expect(field("body").value).toBe("hello");
});

test("when the session is over, the message leads to the sign-in and back to this page", async () => {
  await open(reply(answers({ failure: "unauthorized" })));
  await type("body", "hello");
  await press("Send");
  const link = document.querySelector<HTMLAnchorElement>('[role="alert"] a')!;
  expect(link.getAttribute("href")).toBe("/en?next=%2Ftickets%2F7");
  expect(link.target).toBe("_blank");
  expect(field("body").value).toBe("hello");
});

test("what was typed comes back after leaving the page, is announced and can be discarded", async () => {
  await open(reply(answers({})));
  expect(text()).not.toContain(words.restored);
  await type("body", "half a sent");
  await open(reply(answers({})));
  expect(field("body").value).toBe("half a sent");
  expect(document.querySelector('[role="status"]')?.textContent).toContain(words.restored);
  await type("body", "half a sentence");
  await press(words.discard);
  expect(field("body").value).toBe("");
  expect(text()).not.toContain(words.restored);
  await open(reply(answers({})));
  expect(field("body").value).toBe("");
});

test("a draft belongs to one person, one page and one form", async () => {
  await open(reply(answers({})));
  await type("body", "mine");
  await open(reply(answers({}), { draft: "note" }));
  expect(field("body").value).toBe("");
  page.path = "/en/tickets/8";
  await open(reply(answers({})));
  expect(field("body").value).toBe("");
  // The same page in another language
  page.path = "/tickets/7";
  await open(reply(answers({})));
  expect(field("body").value).toBe("mine");
  // Nobody known, as when the API does not answer: nothing is shown and nothing lost
  await open(reply(answers({})), "");
  expect(field("body").value).toBe("");
  expect(sessionStorage).toHaveLength(1);
  await open(reply(answers({})), "b");
  expect(field("body").value).toBe("");
  expect(sessionStorage).toHaveLength(0);
});

test("a draft goes when the form is accepted, and stays when it is not", async () => {
  await open(reply(answers({ failure: "unavailable" })));
  await type("body", "hello");
  await press("Send");
  await open(reply(answers({ done: true })));
  expect(field("body").value).toBe("hello");
  await press("Send");
  expect(sessionStorage).toHaveLength(0);

  await type("body", "again");
  expect(sessionStorage).toHaveLength(1);
  await open(reply(answers({ created: 7 })));
  await press("Send");
  expect(sessionStorage).toHaveLength(0);
});

test("the page after a success leaves no draft behind", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  await open(reply(async () => redirect("/en/tickets/8")));
  await type("body", "hello");
  expect(sessionStorage).toHaveLength(1);
  // There is no router here to follow it
  await press("Send").catch(() => {});
  expect(sessionStorage).toHaveLength(0);
  errors.mockRestore();
});

test("signing out leaves nothing on a shared PC", async () => {
  await open(
    <>
      {reply(answers({}))}
      <SignOutForm>
        <button>Sign out</button>
      </SignOutForm>
    </>,
  );
  await type("body", "secret");
  expect(sessionStorage).toHaveLength(1);
  await press("Sign out");
  expect(sessionStorage).toHaveLength(0);
});

test("a hidden form, or a folded one, shows itself when it holds a draft", async () => {
  await open(reply(answers({})));
  await type("body", "too late?");
  await open(reply(answers({}), { active: false }));
  expect(field("body").value).toBe("too late?");
  await press(words.discard);
  expect(field("body")).toBeNull();

  const folded = (
    <ActionForm action={answers({})} draft="note">
      <FormDetails summary="Note">
        <TextField name="body" label="Note" />
      </FormDetails>
    </ActionForm>
  );
  await open(folded);
  expect(document.querySelector("details")!.open).toBe(false);
  await type("body", "note");
  await open(folded);
  expect(document.querySelector("details")!.open).toBe(true);
});

const ticket = (service: string, requestId: string) => (
  <ActionForm action={answers({ failure: "unavailable" })} draft="ticket">
    <RequestId value={requestId} />
    <SelectField name="serviceId" label="Service" value={service} options={["", "s1", "s2"].map((value) => ({ value, label: value }))} />
    <SelectField name="priority" label="Priority" value={service === "s1" ? "HIGH" : "LOW"} options={["LOW", "HIGH", "URGENT"].map((value) => ({ value, label: value }))} />
    <TextField name="body" label="Text" />
    <SubmitButton>Send</SubmitButton>
  </ActionForm>
);

test("a ticket sent again after a reload is the same request, with the same choices", async () => {
  await open(ticket("s1", "first"));
  await type("body", "hello");
  await type("priority", "URGENT");
  const requestId = field("requestId").value;
  await press("Send");
  await open(ticket("s1", "second"));
  expect(["requestId", "serviceId", "priority", "body"].map((name) => field(name).value)).toEqual([requestId, "s1", "URGENT", "hello"]);
  // Another service was chosen on the way back: the text stays, the choices are those of the service
  await open(ticket("s2", "third"));
  expect(["requestId", "serviceId", "priority", "body"].map((name) => field(name).value)).toEqual([requestId, "s2", "LOW", "hello"]);
  // Something else from here on, so another request
  await press(words.discard);
  expect(field("requestId").value).not.toBe(requestId);
});

test("a page that comes back as it was does not use its request again", async () => {
  await open(ticket("s1", "used"));
  expect(field("requestId").value).toMatch(/^[0-9a-f-]{36}$/);
});

test("a page that says the same already shows no notice", async () => {
  const edit = (value: string) => (
    <ActionForm action={answers({})} draft="article">
      <TextField name="title" label="Title" value={value} />
    </ActionForm>
  );
  await open(edit("old"));
  await type("title", "new");
  await open(edit("new"));
  expect(text()).not.toContain(words.restored);
  await open(edit("old"));
  expect(field("title").value).toBe("new");
  await type("title", "old");
  await open(edit("old"));
  expect(text()).not.toContain(words.restored);
});

test("without a storage the form works as ever", async () => {
  vi.stubGlobal("sessionStorage", { getItem: () => { throw new Error("off"); }, setItem: () => { throw new Error("full"); } });
  const action = answers({ done: true });
  await open(reply(action));
  await type("body", "hello");
  await press("Send");
  expect(action).toHaveBeenCalledTimes(1);
  vi.unstubAllGlobals();
});
