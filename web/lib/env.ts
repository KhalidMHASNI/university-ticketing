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

export function missingEnv(): string[] {
  return names.filter((name) => !process.env[name]);
}
