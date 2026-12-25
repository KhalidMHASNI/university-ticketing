import { expect, test, vi } from "vitest";
import { signInWithKeycloak } from "@/app/actions";

const { signIn } = vi.hoisted(() => ({ signIn: vi.fn() }));
vi.mock("@/auth", () => ({ signIn, signOut: vi.fn() }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "ar" }));

test("signing in leads to the ticket that was asked for, or home, and never out of the app", async () => {
  const leadsTo = async (ticket?: string) => {
    const form = new FormData();
    if (ticket !== undefined) form.set("ticket", ticket);
    await signInWithKeycloak(form);
    return signIn.mock.lastCall![1].redirectTo;
  };
  expect(await leadsTo("7")).toBe("/ar/tickets/7");
  for (const other of [undefined, "", "//evil.test", "7/../../x", "https://evil.test"]) expect(await leadsTo(other)).toBe("/ar/home");
});
