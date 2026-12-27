package io.github.khalidmhasni.ticketing.user;

import java.util.Collection;
import java.util.Comparator;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;

import org.springframework.security.oauth2.jwt.Jwt;

import io.github.khalidmhasni.ticketing.mcp.Assistant;

/** Declared from lowest to highest: a token with several roles counts as the highest one. */
public enum Role {
    REQUESTER, AGENT, ADMIN;

    /** What the token allows. Through an assistant, an administrator is an agent. */
    public static Optional<Role> of(Jwt token) {
        return ofPerson(token).map(role -> role == ADMIN && Assistant.isMeantBy(token) ? AGENT : role);
    }

    /** The role of the person in Keycloak, whoever acts for them. Only for their profile. */
    public static Optional<Role> ofPerson(Jwt token) {
        if (!(token.getClaim("realm_access") instanceof Map<?, ?> realmAccess)
                || !(realmAccess.get("roles") instanceof Collection<?> names)) {
            return Optional.empty();
        }
        return Stream.of(values())
                .filter(role -> names.contains(role.name().toLowerCase(Locale.ROOT)))
                .max(Comparator.naturalOrder());
    }
}
