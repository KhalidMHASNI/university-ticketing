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

  await requester.goto("/en/tickets/new");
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
  await agent.waitForURL(`**${path}`);
  await button(agent, en.ticket.take).click();
  await expect(agent.getByText(en.ticket.assigned)).toBeVisible();
  await button(agent, en.moves.IN_PROGRESS).click();
  await expect(agent.getByText(en.ticket.moved)).toBeVisible();
  await agent.getByText(en.ticket.addNote).click();
  await agent.getByLabel(en.ticket.noteText, { exact: true }).fill(secret);
  await button(agent, en.ticket.saveNote).click();
  await expect(agent.getByText(en.ticket.noteSaved)).toBeVisible();
  await expect(agent.getByText(secret)).toBeVisible();
  await agent.getByLabel(en.ticket.replyText).fill("Which building?");
  await button(agent, en.ticket.sendToRequester).click();
  await expect(agent.getByText(en.ticket.replySent)).toBeVisible();
  await button(agent, en.moves.WAITING).click();
  await expect(button(agent, en.moves.IN_PROGRESS)).toBeVisible();

  expect(await received(requester)).not.toContain(secret);
  await expect(requester.getByText("Which building?")).toBeVisible();
  const found = await requester.request.get(`/en/search?q=${secret}`);
  expect(await found.json()).toEqual([]);
  await requester.goto("/en/notifications");
  expect(await received(requester)).not.toMatch(/INTERNAL_NOTE|secret-/);

  await requester.goto(path);
  await requester.getByLabel(en.ticket.replyText).fill("Building B");
  await button(requester, en.ticket.sendToUnit).click();
  await expect(requester.getByText(en.ticket.replySent)).toBeVisible();
  // The reply of the requester sets the work going again
  await expect(requester.getByText(en.statuses.IN_PROGRESS, { exact: true }).first()).toBeVisible();

  await agent.reload();
  await expect(agent.getByText("Building B")).toBeVisible();
  await button(agent, en.moves.RESOLVED).click();
  await expect(agent.getByText(en.statuses.RESOLVED, { exact: true }).first()).toBeVisible();

  await admin.goto(path);
  await expect(admin.getByText(secret)).toBeVisible();
  await admin.getByText(en.ticket.close, { exact: true }).click();
  await button(admin, en.moves.CLOSED).click();
  await expect(admin.getByText(en.ticket.closed)).toBeVisible();

  expect(await received(requester)).not.toContain(secret);
  await expect(requester.getByText(en.ticket.closed)).toBeVisible();
});
