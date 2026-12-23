import { en, expect, signIn, test } from "./people";

test.use({ javaScriptEnabled: false });

test("without JavaScript: sign in, open a ticket, reply, sign out", async ({ page }) => {
  await signIn(page, "requester");
  await page.getByRole("link", { name: en.notifications.title }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.notifications.title);
  await page.getByRole("link", { name: en.palette.open }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.tickets.title);

  await page.goto("/en/tickets/new");
  await page.getByRole("link", { name: en.serviceChoice.other }).click();
  const subject = `e2e without JavaScript ${Date.now()}`;
  await page.getByLabel(en.tickets.subject).fill(subject);
  await page.getByRole("button", { name: en.newTicket.submit }).click();
  await expect(page.getByLabel(en.newTicket.description)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel(en.tickets.subject)).toHaveValue(subject);

  await page.getByLabel(en.tickets.category).selectOption("OTHER");
  await page.getByLabel(en.newTicket.description).fill("As plain as it gets");
  await page.getByRole("button", { name: en.newTicket.submit }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(subject);
  await page.getByLabel(en.ticket.replyText).fill("One more thing");
  await page.getByRole("button", { name: en.ticket.sendToUnit }).click();
  await expect(page.getByText("One more thing")).toBeVisible();

  await page.getByRole("button", { name: en.ui.account }).click();
  await page.getByRole("button", { name: en.ui.theme.dark }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: en.ui.account }).click();
  await page.getByRole("button", { name: en.nav.signOut }).click();
  await expect(page.locator("main form button")).toHaveText(en.landing.signIn);
});
