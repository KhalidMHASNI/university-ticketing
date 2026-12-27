const names = [
  "API_URL",
  "AUTH_URL",
  "AUTH_SECRET",
  "AUTH_KEYCLOAK_ID",
  "AUTH_KEYCLOAK_SECRET",
  "AUTH_KEYCLOAK_ISSUER",
] as const;

export function env(name: (typeof names)[number]): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

/** The address of the MCP server. Without it nothing in the website speaks of assistants. */
export function mcpUrl(): string | undefined {
  const value = process.env.MCP_URL;
  if (!value) return undefined;
  // People paste it into a terminal, so nothing that any shell could interpret
  if (!/^https?:\/\/[\w.:/-]+$/.test(value) || !URL.canParse(value)) {
    throw new Error("MCP_URL must be an http(s) address of letters, digits and . : / - _ only");
  }
  return value;
}

export function missingEnv(): string[] {
  return names.filter((name) => !process.env[name]);
}
