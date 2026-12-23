import { type Browser, type BrowserContextOptions, expect, type Page, test as base } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };

// The users of keycloak/ticketing-realm.json
export const names = {
  requester: "Salma Benkirane",
  requester2: "Youssef El Amrani",
  agent: "Imane Tazi",
  admin: "Karim Ouazzani",
} as const;

export type Username = keyof typeof names;
type Session = Awaited<ReturnType<ReturnType<Page["context"]>["storageState"]>>;

export async function signIn(page: Page, username: Username, path = "/en") {
  const password = process.env.DEV_USER_PASSWORD;
  if (!password) throw new Error("DEV_USER_PASSWORD is missing: the password of the development users");
  await page.goto(path);
  await page.locator("main form button").click();
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(password);
  await page.locator("#kc-login").click();
  await page.waitForURL(/\/home$/);
}

/** Fails the test on what a user would not see: script errors, and anything the content security policy refused. */
function watch(page: Page, problems: string[]) {
  page.on("pageerror", (error) => problems.push(`${page.url()}: ${error.message}`));
  page.on("console", (message) => {
    // A 404 page is an error to the browser, but one that the tests ask for
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) {
      problems.push(`${page.url()}: ${message.text()}`);
    }
  });
}

interface Fixtures {
  /** A page of a signed-in user, each time in a browser context of its own */
  as: (username: Username, options?: BrowserContextOptions) => Promise<Page>;
  problems: string[];
}

export const test = base.extend<Fixtures, { sessions: Map<Username, Session> }>({
  // In memory only: sessions hold tokens
  sessions: [async ({}, provide) => provide(new Map()), { scope: "worker" }],
  problems: [
    async ({ context }, provide) => {
      const problems: string[] = [];
      context.on("page", (page) => watch(page, problems));
      await provide(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
  as: async ({ browser, sessions, problems }, provide) => {
    const contexts: Awaited<ReturnType<Browser["newContext"]>>[] = [];
    await provide(async (username, options) => {
      if (!sessions.has(username)) {
        const context = await browser.newContext();
        await signIn(await context.newPage(), username);
        sessions.set(username, await context.storageState());
        await context.close();
      }
      const context = await browser.newContext({ ...options, storageState: sessions.get(username) });
      contexts.push(context);
      const page = await context.newPage();
      watch(page, problems);
      return page;
    });
    await Promise.all(contexts.map((context) => context.close()));
  },
});

export { en, expect };
