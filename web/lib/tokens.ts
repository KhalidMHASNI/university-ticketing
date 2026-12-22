import "server-only";
import { getToken, type JWT } from "next-auth/jwt";
import { env } from "./env";

/** What the encrypted, httpOnly session cookie holds. Never pass it to a client component. */
export interface Tokens extends JWT {
  accessToken: string;
  refreshToken: string;
  idToken: string;
  /** Seconds since 1970 */
  expiresAt: number;
}

const MARGIN_SECONDS = 30;

export function isExpired({ expiresAt }: Tokens): boolean {
  return Date.now() / 1000 > expiresAt - MARGIN_SECONDS;
}

export async function readTokens(headers: Headers): Promise<Tokens | null> {
  return (await getToken({
    req: { headers },
    secret: env("AUTH_SECRET"),
    secureCookie: env("AUTH_URL").startsWith("https://"),
  })) as Tokens | null;
}

/** Returns null when the refresh token is no longer good: the user has to sign in again. */
// shortcut: simultaneous refreshes need the realm's revokeRefreshToken to be false, serialise them if rotation is switched on
export async function refreshIfExpired(tokens: Tokens): Promise<Tokens | null> {
  if (!isExpired(tokens)) return tokens;
  let response: Response;
  try {
    response = await fetch(`${env("AUTH_KEYCLOAK_ISSUER")}/protocol/openid-connect/token`, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: tokens.refreshToken,
        client_id: env("AUTH_KEYCLOAK_ID"),
        client_secret: env("AUTH_KEYCLOAK_SECRET"),
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (error) {
    // An outage must not sign everyone out: keep the session and try again on the next request
    console.error("Keycloak unreachable, access token not refreshed:", error);
    return tokens;
  }
  const body = await response.json().catch(() => null);
  if (response.status === 400 && body?.error === "invalid_grant") return null;
  if (!response.ok || !body) {
    // Our fault or Keycloak's, a wrong client secret for example, so not a reason to end the session either
    console.error(`Access token not refreshed: Keycloak answered ${response.status}`);
    return tokens;
  }
  return {
    ...tokens,
    accessToken: body.access_token,
    refreshToken: body.refresh_token ?? tokens.refreshToken,
    idToken: body.id_token ?? tokens.idToken,
    expiresAt: Math.floor(Date.now() / 1000) + body.expires_in,
  };
}
