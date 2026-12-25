import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { navigation } from "@/lib/navigation";
import { expect, test } from "./people";

/** Wide and narrow, light and dark, left to right and right to left, two at a time. */
async function check(page: Page, path: string) {
  for (const look of [
    { locale: "fr", theme: "light", width: 1280 },
    { locale: "ar", theme: "dark", width: 360 },
  ] as const) {
    await page.setViewportSize({ width: look.width, height: 800 });
    await page.emulateMedia({ colorScheme: look.theme, reducedMotion: "reduce" });
    const response = await page.goto(`/${look.locale}${path}`);
    expect(response!.status(), path).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    // Text that is still fading in has too little contrast
    await page.evaluate(() => Promise.allSettled(document.getAnimations().map(({ finished }) => finished)));
    const { violations } = await new AxeBuilder({ page }).analyze();
    const found = violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(", ")}`);
    expect.soft(found, `${path} ${look.locale}`).toEqual([]);
    const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const cut = page.locator(".bottom-link span:visible").evaluateAll((labels) => labels.filter((label) => label.scrollWidth > label.clientWidth).map((label) => label.textContent));
    expect.soft(await cut, `${path} ${look.locale}: labels cut off`).toEqual([]);
    expect.soft(tooWide, `${path} ${look.locale}: scrolls sideways`).toBeLessThanOrEqual(0);
  }
}

test("landing page", ({ page }) => check(page, ""));

for (const [username, role] of [["requester", "REQUESTER"], ["agent", "AGENT"], ["admin", "ADMIN"]] as const) {
  test(`every page of ${role}`, async ({ as }) => {
    test.slow();
    const page = await as(username);
    for (const { href } of [...navigation(role), { href: "/notifications" }, { href: role === "REQUESTER" ? "/tickets/new?service=none" : "/stats/report" }]) {
      await check(page, href);
    }
  });
}

test("the form of a new ticket", async ({ as }) => {
  const page = await as("requester");
  await page.goto("/fr/tickets/new");
  const service = await page.locator('main a[href*="?service="]').first().getAttribute("href");
  await check(page, service!.replace("/fr", ""));
});

test("the first ticket of the list, and the open layers", async ({ as }) => {
  const page = await as("agent");
  await page.goto("/fr/tickets");
  const links = await page.locator("main a").evaluateAll((all) => all.map((link) => link.getAttribute("href")!));
  const ticket = links.find((href) => /\/tickets\/\d+$/.test(href))!.replace("/fr", "");
  await check(page, ticket);
  await check(page, `${ticket}/receipt`);
  await page.goto(`/fr${ticket}`);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("listbox")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press("Escape");
  await page.locator('header a[aria-haspopup][href$="/notifications"]').click();
  await expect(page.locator("header [role=dialog]")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
