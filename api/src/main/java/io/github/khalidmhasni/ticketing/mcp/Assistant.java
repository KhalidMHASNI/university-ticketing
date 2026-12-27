package io.github.khalidmhasni.ticketing.mcp;

import java.util.List;

import org.springframework.security.oauth2.jwt.Jwt;

/** A program that acts for the person who signed in, such as Claude. Its rules are in docs/MCP.md. */
public final class Assistant {

    /** Keycloak puts it into every token of an assistant, and into no other. */
    public static final String AUDIENCE = "ticketing-mcp";

    public static final String READ = "tickets.read";
    public static final String WRITE = "tickets.write";

    private Assistant() {
    }

    /** Also if the token names the audience of the website next to it: the stricter rules win. */
    public static boolean isMeantBy(Jwt token) {
        return token.getAudience() != null && token.getAudience().contains(AUDIENCE);
    }

    public static boolean hasScope(Jwt token, String scope) {
        var scopes = token.getClaimAsString("scope");
        return scopes != null && List.of(scopes.split(" ")).contains(scope);
    }
}
