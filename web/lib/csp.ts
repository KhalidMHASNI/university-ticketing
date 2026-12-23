import { env } from "./env";

/**
 * What a page may load and where it may send something. Next puts the nonce on its own scripts, which it reads from this
 * header in the request, see proxy.ts. An injected script has no nonce, so the browser does not run it.
 */
export function contentSecurityPolicy(nonce: string): string {
  // Only `next dev`: React compiles in the browser, and styles are inline there
  const development = process.env.NODE_ENV === "development";
  return Object.entries({
    "default-src": "'none'",
    "script-src": `'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    "style-src": `'self'${development ? " 'unsafe-inline'" : ""}`,
    "img-src": "'self'",
    "font-src": "'self'",
    "connect-src": "'self'",
    // Without JavaScript the sign-in and sign-out forms are answered with a redirect to Keycloak
    "form-action": `'self' ${new URL(env("AUTH_KEYCLOAK_ISSUER")).origin}`,
    "base-uri": "'none'",
    "frame-ancestors": "'none'",
  })
    .map(([name, value]) => `${name} ${value}`)
    .join("; ");
}
