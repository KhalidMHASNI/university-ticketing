import { en, expect, test } from "./people";

test("another service brings its own category and points, and leaves what was typed", async ({ as }) => {
  const page = await as("requester");
  await page.goto("/en/tickets/new");
  const tiles = page.locator('main a[href*="?service="]');
  const [first, second] = await tiles.evaluateAll((all) => all.map((tile) => new URL((tile as HTMLAnchorElement).href).searchParams.get("service")!));
  await tiles.first().click();
  const service = page.getByLabel(en.serviceChoice.service);
  await expect(service).toHaveValue(first!);
  const points = page.getByRole("heading", { name: en.serviceChoice.hint }).locator("xpath=following-sibling::ul");
  const before = await points.textContent();

  const category = page.locator('[name="category"]');

  await page.getByLabel(en.tickets.subject).fill("A subject");
  await page.getByRole("button", { name: en.newTicket.submit }).click();
  const description = page.getByLabel(en.newTicket.description);
  await expect(description).toHaveAttribute("aria-invalid", "true");
  await description.fill("Some text");
  await service.selectOption(second!);
  await expect(points).not.toHaveText(before!);
  await expect(page).toHaveURL(new RegExp(`service=${second}$`));
  await expect(page.getByLabel(en.tickets.subject)).toHaveValue("A subject");
  await expect(description).toHaveValue("Some text");
  const chosen = await category.inputValue();

  // The address now brings the same
  await page.reload();
  await expect(service).toHaveValue(second!);
  await expect(category).toHaveValue(chosen);
  // Only "Other request" asks for it
  await expect(page.getByLabel(en.tickets.category)).toHaveCount(0);
  await service.selectOption("");
  await expect(page.getByLabel(en.tickets.category)).toBeVisible();
});
