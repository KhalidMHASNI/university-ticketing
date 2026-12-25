// @vitest-environment happy-dom
import { encode } from "next-auth/jwt";
import { NextIntlClientProvider } from "next-intl";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET } from "@/app/[locale]/(app)/tickets/[number]/state/route";
import { TicketNews } from "@/components/ticket/ticket-news";
import type { TicketDetail } from "@/lib/api";
import { ticketState } from "@/lib/ticket-state";
import messages from "@/messages/en.json";

const COOKIE = "authjs.session-token";
const { request, refresh } = vi.hoisted(() => ({ request: { headers: new Headers() }, refresh: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/navigation", async (original) => ({ ...(await original<object>()), useRouter: () => ({ refresh }) }));

const ticket = {
  number: 7, version: 3, status: "IN_PROGRESS", assignee: { id: "a", name: "Agent A" }, attachments: [], messages: [{ id: 1 }], history: [{ id: 1 }],
  updatedAt: "2026-08-22T10:00:00Z", widerProblem: false,
} as unknown as TicketDetail;
const reply = { id: 2 } as TicketDetail["messages"][number];

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubEnv("API_URL", "http://api.test");
  vi.stubEnv("AUTH_URL", "http://localhost:3000");
  vi.stubEnv("AUTH_SECRET", "test-secret");
  const token = { accessToken: "the-token", refreshToken: "r", idToken: "i", expiresAt: Date.now() / 1000 + 200 };
  request.headers = new Headers({ cookie: `${COOKIE}=${await encode({ token, secret: "test-secret", salt: COOKIE })}` });
  HTMLElement.prototype.showPopover ??= () => {};
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  document.body.replaceChildren();
});

const state = (number: string) => GET(new Request("http://localhost:3000"), { params: Promise.resolve({ locale: "en", number }) });

test("the route tells what the page shows its reader, and nothing that betrays more", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(ticket));
  vi.stubGlobal("fetch", fetch);
  expect(await (await state("7")).json()).toEqual({ messages: 1, rest: "IN_PROGRESS Agent A 0" });
  // With the reader's own token: the API leaves out what is internal
  expect(fetch.mock.calls[0]).toMatchObject(["http://api.test/api/tickets/7", { headers: { Authorization: "Bearer the-token" } }]);
  // These also change with the work of the unit and with the tickets of others
  expect(ticketState({ ...ticket, version: 9, updatedAt: "2026-08-23T10:00:00Z", widerProblem: true, history: [] })).toEqual(ticketState(ticket));
  expect((await state("7/messages")).status).toBe(404);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("news is said once somebody else wrote, and shown only when asked for", async () => {
  vi.useFakeTimers();
  let now = ticket;
  vi.stubGlobal("fetch", async () => Response.json(ticketState(now)));
  const root: Root = createRoot(document.body.appendChild(document.createElement("div")));
  const render = (shown: TicketDetail) =>
    act(async () =>
      root.render(
        <NextIntlClientProvider locale="en" messages={messages}>
          <TicketNews number={7} seen={ticketState(shown)} />
          <p id="message-2" tabIndex={-1} />
        </NextIntlClientProvider>,
      ),
    );
  const minute = () => act(async () => vi.advanceTimersByTimeAsync(70_000));
  await render(ticket);
  await minute();
  expect(document.querySelector("button")).toBeNull();

  now = { ...ticket, messages: [...ticket.messages, reply] };
  await minute();
  expect(document.querySelector('[role="status"]')?.textContent).toContain("One new message.");
  expect(refresh).not.toHaveBeenCalled();
  await act(async () => document.querySelector("button")!.click());
  expect(refresh).toHaveBeenCalledTimes(1);
  await render(now);
  expect(document.querySelector("button")).toBeNull();
  expect(document.activeElement?.id).toBe("message-2");

  now = { ...now, status: "RESOLVED" };
  await minute();
  expect(document.querySelector('[role="status"]')?.textContent).toContain(messages.ticket.changed);
  // One's own change brings a newer page
  await render(now);
  expect(document.querySelector("button")).toBeNull();
  await act(async () => root.unmount());
});
