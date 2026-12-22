import NextAuth from "next-auth";
import Keycloak from "next-auth/providers/keycloak";
import { refreshIfExpired, type Tokens } from "./lib/tokens";

// `auth` is left out on purpose: on the server it returns the whole token, which could then reach a client component.
// Use lib/api.ts instead.
export const { handlers, signIn, signOut } = NextAuth({
  providers: [Keycloak({ checks: ["pkce", "state"] })],
  session: { strategy: "jwt" },
  // proxy.ts adds the language
  pages: { signIn: "/", error: "/" },
  callbacks: {
    jwt({ token, account }) {
      if (!account) return refreshIfExpired(token as Tokens);
      return {
        accessToken: account.access_token,
        refreshToken: account.refresh_token,
        idToken: account.id_token,
        expiresAt: account.expires_at,
      };
    },
  },
});
