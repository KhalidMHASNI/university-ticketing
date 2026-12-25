import { expect, test } from "vitest";
import { askedPage, pageAfterSignIn } from "@/lib/return";

const next = (page: string, locale = "fr") => pageAfterSignIn(`/fr?${new URLSearchParams({ next: page })}`, locale);

test("a sign-in leads to the page that was asked for, in the language chosen meanwhile", () => {
  expect(askedPage("/ar/tickets?q=a%26b&page=2")).toBe("/tickets?q=a%26b&page=2");
  expect(next("/tickets?q=a%26b&page=2")).toBe("/fr/tickets?q=a%26b&page=2");
  expect(next("/tickets/7", "ar")).toBe("/ar/tickets/7");
  expect(next("/en/tickets/7")).toBe("/fr/tickets/7");
  // On a page that says that the session is over
  expect(pageAfterSignIn("/en/tickets/7?missing=1", "en")).toBe("/en/tickets/7?missing=1");
});

test("without a page to go to, it leads to the start", () => {
  for (const asked of [null, "/", "/fr", "/fr/", "/fr?error=Configuration", "/ar?next="]) expect(pageAfterSignIn(asked, "fr"), String(asked)).toBe("/fr/home");
  expect(askedPage(null)).toBeUndefined();
  expect(askedPage("/fr")).toBeUndefined();
  expect(next(`/tickets?q=${"x".repeat(3000)}`)).toBe("/fr/home");
});

test("an address made by somebody else never leaves the site", () => {
  const site = "https://tickets.test";
  const attempts = [
    "//evil.test", "///evil.test", "/\\evil.test", "\\\\evil.test", "https://evil.test", "https:evil.test", "javascript:alert(1)", "evil.test", ".evil.test", "@evil.test",
    "/%2Fevil.test", "/%5Cevil.test", "/\t/evil.test", "/\n/evil.test", " //evil.test", "/..//evil.test", "/%2e%2e//evil.test", "/fr//evil.test", "/fr/..//evil.test",
    "/en\\evil.test", "/tickets/../../..//evil.test", "?next=//evil.test", "#//evil.test", "/:80@evil.test", "/fr@evil.test",
  ];
  for (const attempt of attempts) {
    const page = next(attempt);
    expect(page, attempt).toMatch(/^\/fr\/[^/\\]|^\/fr\/\//);
    // As a browser reads it, and as Auth.js puts it behind its own address
    for (const url of [new URL(page, `${site}/fr`), new URL(site + page)]) {
      expect(url.origin, attempt).toBe(site);
      expect(url.pathname.startsWith("/fr/"), attempt).toBe(true);
    }
  }
});
