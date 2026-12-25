import "server-only";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { cache } from "react";
import { redirect } from "@/i18n/navigation";
import { type components, roleValues } from "./api-schema";
import { env } from "./env";
import { ASKED, askedPage } from "./return";
import { readTokens } from "./tokens";

type Schemas = components["schemas"];
export type User = Schemas["User"];
export type ManagedUser = Schemas["ManagedUser"];
export type Role = Schemas["Role"];
export type Entity = Schemas["Entity"];
export type Template = Schemas["Template"];
export type Article = Schemas["Article"];
export type ArticleDraft = Schemas["ArticleDraft"];
export type ArticleFeedback = Schemas["ArticleFeedback"];
export type ArticleProposal = Schemas["ArticleProposal"];
export type Load = Schemas["Load"];
export type MissedSearch = Schemas["MissedSearch"];
export type Category = Schemas["Category"];
export type EntityToEdit = Schemas["EntityToEdit"];
export type Sla = Schemas["Sla"];
export type FollowUp = Schemas["FollowUp"];
export type Service = Schemas["Service"];
export type Calendar = Schemas["Calendar"];
export type Setup = Schemas["Setup"];
export type CalendarPeriod = Schemas["CalendarPeriod"];
export type DayOff = Schemas["DayOff"];
export type WorkingHours = Schemas["WorkingHours"];
export type AuditEntry = Schemas["AuditEntry"];
export type AuditPage = Schemas["AuditPage"];
export type Person = Schemas["Person"];
export type Requester = Schemas["Requester"];
export type RequesterDetail = Schemas["RequesterDetail"];
export type Status = Schemas["Status"];
export type Priority = Schemas["Priority"];
export type Ticket = Schemas["Ticket"];
export type TicketPage = Schemas["TicketPage"];
export type TicketDetail = Schemas["TicketDetail"];
export type Message = Schemas["Message"];
export type Point = Schemas["Point"];
export type HistoryEntry = Schemas["HistoryEntry"];
export type Announcement = Schemas["ShownAnnouncement"];
export type Notification = Schemas["Notification"];
export type UnreadCount = Schemas["UnreadCount"];

const failures = {
  400: "invalid",
  401: "unauthorized",
  403: "forbidden",
  404: "notFound",
  409: "conflict",
  // More requests than one user may send, see the rate limits of the API: nothing was done
  429: "busy",
} as const;

/** Each one has a message under `failures` in the message files. */
export type Failure = (typeof failures)[keyof typeof failures] | "unavailable";

/** A ticket that is in the way of linking several, and why. */
export type Refusal = Schemas["LinkProblem"]["refused"][number];

export type Result<T> = { ok: true; data: T } | { ok: false; failure: Failure; refused?: Refusal[] };

export interface Write {
  method: "POST" | "PUT" | "DELETE";
  body?: unknown;
}

/** Calls the API as the signed-in user. Without a session, a page sends the user to the sign-in page. */
export async function api<T>(path: string, init?: Write): Promise<Result<T>> {
  const received = await headers();
  const tokens = await readTokens(received);
  if (!tokens) {
    // A redirect would throw away what the user typed
    if (init) return { ok: false, failure: "unauthorized" };
    const next = askedPage(received.get(ASKED));
    return redirect({ href: { pathname: "/", query: next && { next } }, locale: await getLocale() });
  }

  // Without the query, which holds what the user searched for
  const call = `API ${init?.method ?? "GET"} ${path.split("?")[0]}`;
  try {
    const response = await fetch(env("API_URL") + path, {
      method: init?.method,
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      headers: {
        Authorization: `Bearer ${tokens.accessToken}`,
        "Content-Type": "application/json",
        // The language of emails to them. Asked for by every page, but never by a route, which does not know its language
        ...(path === "/api/me" && { "Accept-Language": await getLocale() }),
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return { ok: true, data: response.status === 204 ? (undefined as T) : await response.json() };

    // The problem's detail is in English and for developers: it goes to the log, the page shows its own message
    const problem = await response.text();
    console.error(`${call}: ${response.status} ${problem}`);
    return { ok: false, failure: failures[response.status as keyof typeof failures] ?? "unavailable", ...refusals(problem) };
  } catch (error) {
    console.error(`${call}:`, error);
    return { ok: false, failure: "unavailable" };
  }
}

/** What else the problem says that a page can translate. */
function refusals(problem: string): { refused?: Refusal[] } {
  try {
    const { refused } = JSON.parse(problem);
    return Array.isArray(refused) ? { refused } : {};
  } catch {
    // A proxy in between answers with a page
    return {};
  }
}

/**
 * From the token, as the API does it, so that a page can ask at once for what its reader may see, together with getMe.
 * It only decides what is asked for: the API checks the token itself.
 */
export async function getRole(): Promise<Role | undefined> {
  const tokens = await readTokens(await headers());
  try {
    const { realm_access } = JSON.parse(Buffer.from(tokens!.accessToken.split(".")[1]!, "base64url").toString());
    return roleValues.findLast((role) => realm_access.roles.includes(role.toLowerCase()));
  } catch {
    // Nobody is signed in, or somebody without a role: getMe says which
    return undefined;
  }
}

/** Cached for one request, so that the layout and the page share a single call. */
export const getMe = cache(() => api<User>("/api/me"));
export const getTicket = cache((number: string) => api<TicketDetail>(`/api/tickets/${number}`));
