import "server-only";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { cache } from "react";
import { redirect } from "@/i18n/navigation";
import type { components } from "./api-schema";
import { env } from "./env";
import { readTokens } from "./tokens";

type Schemas = components["schemas"];
export type User = Schemas["User"];
export type Role = Schemas["Role"];
export type Entity = Schemas["Entity"];

const failures = {
  400: "invalid",
  401: "unauthorized",
  403: "forbidden",
  404: "notFound",
  409: "conflict",
} as const;

/** Each one has a message under `failures` in the message files. */
export type Failure = (typeof failures)[keyof typeof failures] | "unavailable";

export type Result<T> = { ok: true; data: T } | { ok: false; failure: Failure };

/** Calls the API as the signed-in user. Without a session, sends the user to the sign-in page. */
export async function api<T>(path: string, init?: { method: "POST" | "PUT"; body: unknown }): Promise<Result<T>> {
  const tokens = await readTokens(await headers());
  if (!tokens) return redirect({ href: "/", locale: await getLocale() });

  try {
    const response = await fetch(env("API_URL") + path, {
      method: init?.method,
      body: init && JSON.stringify(init.body),
      headers: { Authorization: `Bearer ${tokens.accessToken}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return { ok: true, data: await response.json() };

    // The problem's detail is in English and for developers: it goes to the log, the page shows its own message
    console.error(`API ${init?.method ?? "GET"} ${path}: ${response.status} ${await response.text()}`);
    return { ok: false, failure: failures[response.status as keyof typeof failures] ?? "unavailable" };
  } catch (error) {
    console.error(`API ${init?.method ?? "GET"} ${path}:`, error);
    return { ok: false, failure: "unavailable" };
  }
}

/** Cached for one request, so that the layout and the page share a single call. */
export const getMe = cache(() => api<User>("/api/me"));
