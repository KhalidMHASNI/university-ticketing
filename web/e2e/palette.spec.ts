import { en, expect, test } from "./people";

test("the palette goes to pages and tickets with the keyboard alone", async ({ as }) => {
  const page = await as("requester");
  await page.goto("/en/home");
  const open = page.getByRole("link", { name: en.palette.open });
  await open.focus();
  await page.keyboard.press("Control+k");
  const field = page.getByRole("combobox", { name: en.palette.label });
  await expect(field).toBeFocused();
  // Only what the role may see
  await expect(page.getByRole("option", { name: en.nav.newTicket })).toBeVisible();
  await expect(page.getByRole("option", { name: en.nav.audit })).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(field).toHaveCount(0);
  await expect(open).toBeFocused();

  await page.keyboard.press("Control+k");
  await page.keyboard.press("ArrowDown");
  const second = page.getByRole("option").nth(1);
  await expect(second).toHaveAttribute("aria-selected", "true");
  expect(await field.getAttribute("aria-activedescendant")).toBe(await second.getAttribute("id"));
  await page.keyboard.press("Enter");
  await page.waitForURL("**/en/tickets");

  await page.keyboard.press("Control+k");
  await field.fill("٩٩٩٩٩٩٩٩");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/en/tickets/99999999");
  await expect(page.getByRole("heading", { name: en.failures.notFound.title })).toBeVisible();

  await page.keyboard.press("Control+/");
  await expect(page.getByRole("dialog", { name: en.palette.shortcuts })).toBeVisible();
});
