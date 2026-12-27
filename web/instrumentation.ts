import { mcpUrl, missingEnv } from "./lib/env";

// Runs when the server starts, not during `next build`, which must work without secrets
export function register() {
  const missing = missingEnv();
  if (missing.length > 0) throw new Error(`Missing environment variables: ${missing.join(", ")}`);
  mcpUrl();
}
