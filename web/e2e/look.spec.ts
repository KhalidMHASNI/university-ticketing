import { expect, test } from "./people";
import ar from "../messages/ar.json" with { type: "json" };
import en from "../messages/en.json" with { type: "json" };
import fr from "../messages/fr.json" with { type: "json" };

for (const [locale, messages, dir] of [["fr", fr, "ltr"], ["ar", ar, "rtl"], ["en", en, "ltr"]] as const) {
  test(`in ${locale}`, async ({ as, page }) => {
    await page.goto(`/${locale}`);
    await expect(page.locator("html")).toHaveAttribute("dir", dir);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages.landing.title);

    const agent = await as("agent");
    await agent.goto(`/${locale}/tickets`);
    await expect(agent.locator("html")).toHaveAttribute("lang", locale);
    await expect(agent.getByRole("heading", { level: 1 })).toHaveText(messages.tickets.title);
    await expect(agent.getByRole("navigation", { name: messages.nav.label }).getByRole("link", { name: messages.nav.tickets })).toHaveAttribute("aria-current", "page");
  });
}

test("the theme is kept, and changes everywhere at once", async ({ as }) => {
  const page = await as("agent", { colorScheme: "light" });
  await page.goto("/en/home");
  const canvas = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await canvas();

  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("dark");
  await page.keyboard.press("Enter");
  expect(await canvas()).not.toBe(light);
  await page.getByRole("button", { name: en.ui.account }).click();
  await expect(page.getByRole("button", { name: en.ui.theme.dark })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
