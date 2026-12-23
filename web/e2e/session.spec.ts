import { en, expect, signIn, test } from "./people";

test("signing in and out", async ({ page, context }) => {
  await page.goto("/en/tickets");
  await expect(page, "without a session").toHaveURL(/\/en$/);

  await signIn(page, "requester2");
  const session = (await context.cookies()).filter(({ name }) => name.includes("session-token"));
  expect(session.length).toBeGreaterThan(0);
  for (const cookie of session) expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  // Nothing that a script could read or send away
  expect(await page.evaluate(() => document.cookie)).not.toContain("session");
  expect(await (await page.request.get("/api/auth/session")).text()).not.toMatch(/token/i);

  await page.getByRole("button", { name: en.ui.account }).click();
  await page.getByRole("button", { name: en.nav.signOut }).click();
  await expect(page.locator("main form button")).toHaveText(en.landing.signIn);
  expect((await context.cookies()).filter(({ name }) => name.includes("session-token"))).toEqual([]);
  await page.goBack();
  await page.goto("/en/tickets");
  await expect(page).toHaveURL(/\/en$/);
  expect((await page.request.get("/en/notifications/count")).status()).toBe(401);

  // Keycloak forgot them too: it asks for the password again
  await page.locator("main form button").click();
  await expect(page.locator("#password")).toBeVisible();
});

test("the browser gets the security headers", async ({ request }) => {
  const [first, second] = [await request.get("/en"), await request.get("/en")];
  const policy = first.headers()["content-security-policy"]!;
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).not.toMatch(/unsafe|https?:\/\/\*|data:/);
  expect(policy, "a nonce is used once").not.toBe(second.headers()["content-security-policy"]);
  for (const path of ["/en", "/icon.svg", "/api/auth/session"]) {
    expect((await request.get(path)).headers(), path).toMatchObject({ "x-content-type-options": "nosniff", "referrer-policy": "same-origin" });
  }
});

test("pages for the unit do not exist for a requester", async ({ as }) => {
  const page = await as("requester");
  for (const path of ["/board", "/stats"]) expect((await page.goto(`/en${path}`))!.status(), path).toBe(404);
  await page.goto("/en/admin/users");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.failures.forbidden.title);
});
