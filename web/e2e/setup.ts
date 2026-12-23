import type { Page } from "@playwright/test";
import { en, expect, names, test, type Username } from "./people";

/** Leaves what is already attached as it is, as long as the two requesters are in different entities. */
test("two requesters in different entities, and a ticket", async ({ as }) => {
  // The API knows people from their first sign-in on
  for (const username of ["requester", "requester2"] as const) await (await as(username)).goto("/en/home");
  const admin = await as("admin");
  const first = await entityOf(admin, "requester");
  const second = await entityOf(admin, "requester2");
  if (!first.value) await attach(admin, "requester", second.value);
  if (!second.value || second.value === first.value) await attach(admin, "requester2", (await entityOf(admin, "requester")).value);

  // Lists and the board are looked at with something in them
  const requester = await as("requester");
  await requester.goto("/en/tickets/new?service=none");
  await requester.getByLabel(en.tickets.category).selectOption("OTHER");
  await requester.getByLabel(en.tickets.subject).fill("e2e: a first ticket");
  await requester.getByLabel(en.newTicket.description).fill("So that nothing is empty");
  await requester.getByRole("button", { name: en.newTicket.submit, exact: true }).click();
  await requester.waitForURL(/\/tickets\/\d+$/);
});

function select(admin: Page, username: Username) {
  return admin.getByLabel(en.users.entityOf.replace("{name}", `\u2068${names[username]}\u2069`));
}

async function entityOf(admin: Page, username: Username) {
  await admin.goto("/en/admin/users");
  return { value: await select(admin, username).inputValue() };
}

/** To any entity but the given one, and to a new one if there is no other. */
async function attach(admin: Page, username: Username, except: string) {
  const options = select(admin, username).locator("option");
  let values = await options.evaluateAll((all) => all.map((option) => (option as HTMLOptionElement).value));
  let free = values.filter((value) => value && value !== except);
  if (free.length === 0) {
    await admin.goto("/en/admin/entities");
    const form = admin.locator("form", { has: admin.getByRole("button", { name: en.entities.add, exact: true }) });
    for (const [label, name] of [
      [en.entities.nameFr, "Établissement d'essai"],
      [en.entities.nameAr, "مؤسسة تجريبية"],
      [en.entities.nameEn, "Trial institution"],
    ] as const) {
      await form.getByLabel(label).fill(name);
    }
    await form.getByRole("button", { name: en.entities.add, exact: true }).click();
    await expect(form.getByText(en.entities.added)).toBeVisible();
    await admin.goto("/en/admin/users");
    values = await options.evaluateAll((all) => all.map((option) => (option as HTMLOptionElement).value));
    free = values.filter((value) => value && value !== except);
  }
  await select(admin, username).selectOption(free[0]!);
  const row = admin.getByRole("row", { name: names[username] });
  await row.getByRole("button", { name: en.users.save }).click();
  await expect(row.getByText(en.users.saved)).toBeVisible();
}
