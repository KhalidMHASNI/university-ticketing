import { routing } from "@/i18n/routing";

/** The request header in which proxy.ts gives the address to the page, which cannot know it otherwise. */
export const ASKED = "x-asked";

const SITE = "http://site.invalid";
const LONGEST = 2000;
const language = new RegExp(`^/(${routing.locales.join("|")})(?=[/?]|$)`);

/** The page somebody asked for without a session, for the address of the sign-in page. Its language can still change there. */
export function askedPage(asked: string | null): string | undefined {
  return asked ? asked.replace(language, "") || undefined : undefined;
}

/**
 * Where a sign-in leads: to the page it was asked on or, on the sign-in page, to the one named in its address.
 * Anybody can write that address, so the answer starts with a language of ours whatever it says: it never leaves the site.
 */
export function pageAfterSignIn(asked: string | null, locale: string): string {
  const here = new URL(SITE + (asked ?? "/"));
  const isSignInPage = here.pathname.replace(language, "").replace("/", "") === "";
  const wanted = isSignInPage ? here.searchParams.get("next") : here.pathname + here.search;
  if (wanted?.startsWith("/") && wanted.length <= LONGEST) {
    const page = new URL(`${SITE}/${locale}${wanted.replace(language, "")}`);
    // "/../x" would climb out of the language
    if (page.pathname.startsWith(`/${locale}/`) && page.pathname !== `/${locale}/`) return page.pathname + page.search;
  }
  return `/${locale}/home`;
}
