import { defineConfig } from "@playwright/test";

// Against a running stack: Keycloak, the API with its database, and the web app in production mode. See e2e/people.ts.
export default defineConfig({
  testDir: "e2e",
  // Runs once before the others: the two requesters need an entity each
  projects: [
    { name: "setup", testMatch: "setup.ts" },
    { name: "tests", dependencies: ["setup"] },
  ],
  fullyParallel: true,
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    channel: process.env.CI ? undefined : "chrome",
    // No traces: they would hold session cookies, and the results of a public pipeline are public
    screenshot: "only-on-failure",
  },
});
