import { createTranslator, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import AssistantPage from "@/app/[locale]/(app)/assistant/page";
import type { Role } from "@/lib/api";
import { mcpUrl } from "@/lib/env";
import messages from "@/messages/en.json";

const { me } = vi.hoisted(() => ({ me: { role: "REQUESTER" as Role } }));
vi.mock("@/lib/api", () => ({ getMe: async () => ({ ok: true, data: me }) }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => createTranslator({ locale: "en", messages, namespace: "assistant" }) }));
afterEach(() => vi.unstubAllEnvs());

async function render(role: Role) {
  me.role = role;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
      {await AssistantPage()}
    </NextIntlClientProvider>,
  );
}

test("only a plain address can end up in a command", () => {
  for (const url of ["http://localhost:8080/mcp", "https://tickets-1.example.test/api_v1/mcp"]) {
    vi.stubEnv("MCP_URL", url);
    expect(mcpUrl()).toBe(url);
  }
  const base = "https://x.test/mcp";
  for (const url of ["localhost:8080/mcp", "ftp://x.test/mcp", "http://x.test:99999/mcp", "http://user@x.test", ` ${base}`, ...[..." ;&|$`'\"\\<>(){}[]*?!#%^~=,\n"].map((character) => base + character)]) {
    vi.stubEnv("MCP_URL", url);
    expect(mcpUrl, url).toThrow("MCP_URL");
  }
});

test("without MCP_URL there is no page", async () => {
  vi.stubEnv("MCP_URL", "");
  await expect(render("AGENT")).rejects.toMatchObject({ digest: expect.stringContaining("404") });
});

test("the page has the commands, the way out, and examples for the role", async () => {
  vi.stubEnv("MCP_URL", "https://x.test/mcp");
  vi.stubEnv("AUTH_KEYCLOAK_ISSUER", "https://id.test/realms/r");
  const { waiting, late } = messages.assistant.examples;
  const requester = await render("REQUESTER");
  expect(requester.replaceAll(/<[^>]+>/g, "")).toContain("claude mcp add --scope user --transport http --client-id assistant --callback-port 8765 tadkira https://x.test/mcp");
  expect(requester).toContain('href="https://id.test/realms/r/account/applications"');
  expect(requester).toContain(waiting);
  expect(requester).not.toContain(late);
  for (const role of ["AGENT", "ADMIN"] as const) {
    const html = await render(role);
    expect(html).toContain(late);
    expect(html).not.toContain(waiting);
  }
});
