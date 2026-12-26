import type { Page } from "@playwright/test";
import { en, expect, test } from "./people";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Everything the page got, also what it does not show: the document and the data for its scripts. */
async function received(page: Page): Promise<string> {
  const response = await page.reload();
  return (await response!.text()) + (await page.content());
}

test("the life of a ticket, and who sees what of it", async ({ as }) => {
  // Several runs may share a database
  const mark = `e2e-${Date.now()}`;
  const subject = `${mark} <img src=x onerror=alert(1)>`;
  const secret = `secret-${mark}`;
  const [requester, other, agent, admin] = await Promise.all([as("requester"), as("requester2"), as("agent"), as("admin")]);

  await requester.goto("/en/tickets/new?service=none");
  await requester.getByLabel(en.tickets.category).selectOption("NETWORK");
  await requester.getByLabel(en.tickets.priority).selectOption("HIGH");
  await requester.getByLabel(en.tickets.subject).fill(subject);
  await requester.getByLabel(en.newTicket.description).fill("Line one\nسطر ثان");
  await button(requester, en.newTicket.submit).click();
  await requester.waitForURL(/\/tickets\/\d+$/);
  const path = new URL(requester.url()).pathname;
  // As text, so nothing in it ran
  await expect(requester.getByRole("heading", { level: 1 })).toContainText("<img src=x onerror=alert(1)>");

  // Not "forbidden", which would tell that the number exists
  await other.goto(path);
  await expect(other.getByRole("heading", { name: en.failures.notFound.title })).toBeVisible();
  await other.goto("/en/tickets");
  await expect(other.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(other.getByText(mark)).toHaveCount(0);
  const hits = await other.request.get(`/en/search?q=${mark}`);
  expect(hits.status()).toBe(200);
  expect(await hits.text()).not.toContain(mark);

  await agent.goto("/en/tickets");
  await agent.getByRole("link", { name: subject }).click();
  // From the list, the address also says to offer the next ticket
  await agent.waitForURL((url) => url.pathname === path);
  await button(agent, en.ticket.take).click();
  await expect(agent.getByText(en.ticket.assigned)).toBeVisible();
  await button(agent, en.moves.IN_PROGRESS).click();
  await expect(agent.getByText(en.ticket.moved)).toBeVisible();
  await agent.getByText(en.ticket.addNote).click();
  await agent.getByLabel(en.ticket.noteText, { exact: true }).fill(secret);
  await button(agent, en.ticket.saveNote).click();
  await expect(agent.getByText(en.ticket.noteSaved)).toBeVisible();
  await expect(agent.getByText(secret)).toBeVisible();
  const internal = agent.locator("section", { has: agent.getByRole("heading", { name: en.files.internal }) });
  await internal.locator("input[type=file]").setInputFiles({ name: `${secret}.txt`, mimeType: "text/plain", buffer: Buffer.from("internal") });
  await internal.getByRole("button", { name: /^Save 1 internal file$/ }).click();
  await expect(internal.getByRole("link", { name: secret })).toBeVisible();
  await agent.getByLabel(en.ticket.replyText).fill("Which building?");
  await button(agent, en.ticket.sendToRequester).click();
  await expect(agent.getByText(en.ticket.replySent)).toBeVisible();
  await button(agent, en.moves.WAITING).click();
  await expect(button(agent, en.moves.IN_PROGRESS)).toBeVisible();

  expect(await received(requester)).not.toContain(secret);
  await expect(requester.locator("#message-1").getByText("Which building?")).toBeVisible();
  const found = await requester.request.get(`/en/search?q=${secret}`);
  expect(await found.json()).toEqual([]);
  await requester.goto("/en/notifications");
  await expect(requester.getByRole("link", { name: "replied" }).first()).toBeVisible();
  expect(await received(requester)).not.toContain(secret);
  const latest: { type: string }[] = await (await requester.request.get("/en/notifications/latest")).json();
  expect(latest.map(({ type }) => type)).not.toContain("INTERNAL_NOTE");

  await requester.goto(path);
  await requester.getByLabel(en.ticket.replyText).fill("Building B");
  await button(requester, en.ticket.sendToUnit).click();
  await expect(requester.getByText(en.ticket.replySent)).toBeVisible();
  // The reply of the requester sets the work going again
  await expect(requester.locator("[aria-current=step]")).toContainText(en.statuses.IN_PROGRESS);

  const files = requester.locator("section", { has: requester.getByRole("heading", { name: en.files.title, exact: true }) });
  await files.locator("input[type=file]").setInputFiles({ name: "خطة plan.txt", mimeType: "text/plain", buffer: Buffer.from("the plan") });
  await files.getByRole("button", { name: /^Send 1 file$/ }).click();
  await expect(files.getByRole("link", { name: "plan.txt" })).toBeVisible();

  await agent.reload();
  await expect(agent.getByText("Building B")).toBeVisible();
  const link = agent.getByRole("link", { name: "plan.txt" }).last();
  const file = await agent.request.get((await link.getAttribute("href"))!);
  expect(await file.text()).toBe("the plan");
  // Saved, never opened as a page of this site
  expect(file.headers()["content-disposition"]).toMatch(/^attachment/);
  expect(file.headers()["content-security-policy"]).toContain("sandbox");
  expect((await other.request.get((await link.getAttribute("href"))!)).url()).not.toContain("/files/");
  await button(agent, en.moves.RESOLVED).click();
  await expect(agent.locator("[aria-current=step]")).toContainText(en.statuses.RESOLVED);

  // On paper there is nothing internal for anybody
  for (const page of [requester, agent]) {
    await page.goto(`${path}/receipt`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("قطب الرقمنة");
    await expect(page.getByText(subject)).toBeVisible();
    expect(await received(page)).not.toContain(secret);
  }
  expect((await other.goto(`${path}/receipt`))!.status()).toBe(404);
  await requester.goto(path);
  await agent.goto(path);

  await admin.goto(path);
  await expect(admin.getByText(secret, { exact: true })).toBeVisible();
  await admin.getByText(en.ticket.close, { exact: true }).click();
  await button(admin, en.moves.CLOSED).click();
  await expect(admin.getByText(en.ticket.closed)).toBeVisible();

  expect(await received(requester)).not.toContain(secret);
  await expect(requester.getByText(en.ticket.closedForRequester)).toBeVisible();
});
