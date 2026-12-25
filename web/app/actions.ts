"use server";

import { getLocale } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/auth";
import { env } from "@/lib/env";
import { isPreference, YEAR_SECONDS } from "@/lib/preferences";
import { ASKED, pageAfterSignIn } from "@/lib/return";
import { readTokens } from "@/lib/tokens";

export async function signInWithKeycloak() {
  const locale = await getLocale();
  await signIn("keycloak", { redirectTo: pageAfterSignIn((await headers()).get(ASKED), locale) }, { ui_locales: locale });
}

export async function signOutEverywhere() {
  const tokens = await readTokens(await headers());
  await signOut({ redirect: false });
  if (!tokens) redirect("/");
  const query = new URLSearchParams({
    id_token_hint: tokens.idToken,
    // Must be registered in Keycloak; proxy.ts then restores the language from its cookie
    post_logout_redirect_uri: new URL(env("AUTH_URL")).origin,
    ui_locales: await getLocale(),
  });
  redirect(`${env("AUTH_KEYCLOAK_ISSUER")}/protocol/openid-connect/logout?${query}`);
}

/** For browsers without JavaScript; the others do it themselves, see components/shell/preferences.tsx. */
export async function savePreference(form: FormData) {
  const jar = await cookies();
  for (const [name, value] of form) {
    if (isPreference(name, value)) jar.set(name, String(value), { path: "/", maxAge: YEAR_SECONDS, sameSite: "lax" });
  }
}
