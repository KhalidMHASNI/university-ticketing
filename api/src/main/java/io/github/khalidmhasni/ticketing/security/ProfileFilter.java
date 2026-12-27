package io.github.khalidmhasni.ticketing.security;

import java.io.IOException;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

import io.github.khalidmhasni.ticketing.error.Problems;
import io.github.khalidmhasni.ticketing.mcp.Assistant;
import io.github.khalidmhasni.ticketing.user.Role;
import io.github.khalidmhasni.ticketing.user.User;
import io.github.khalidmhasni.ticketing.user.UserRepository;

/** Keeps the caller's profile in step with their token, whichever endpoint they call first. */
class ProfileFilter extends OncePerRequestFilter {

    private final UserRepository users;

    ProfileFilter(UserRepository users) {
        this.users = users;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken authentication) {
            var token = authentication.getToken();
            var id = UUID.fromString(token.getSubject());
            var role = Role.ofPerson(token);
            var assistant = Assistant.isMeantBy(token);
            // Its Keycloak client may leave out what the one of the website sends: then what is known stays.
            var known = assistant ? users.find(id) : Optional.<User>empty();
            var email = text(token, "email");
            if (role.isEmpty()) {
                if (!assistant) {
                    users.removeRole(id);
                }
            } else if (!users.save(id, displayName(token, known), email == null ? known.map(User::email).orElse(null) : email,
                    role.get(), assistant ? null : language(request))) {
                // Their token stays good for some minutes, or for as long as nobody closes their account in Keycloak.
                Problems.write(response, HttpStatus.FORBIDDEN);
                return;
            }
        }
        chain.doFilter(request, response);
    }

    /** Keycloak leaves out the name of a user who has neither first nor last name. */
    private static String displayName(Jwt token, Optional<User> known) {
        return Stream.of(text(token, "name"), known.map(User::name).orElse(null), text(token, "preferred_username"))
                .filter(name -> name != null && !name.isBlank())
                .findFirst()
                .orElseGet(token::getSubject);
    }

    /** Our web app names the one language that the person has chosen. Null for what browsers and other programs send. */
    private static String language(HttpServletRequest request) {
        var language = request.getHeader("Accept-Language");
        return language != null && Set.of("fr", "ar", "en").contains(language) ? language : null;
    }

    /** PostgreSQL cannot store the character 0. */
    private static String text(Jwt token, String claim) {
        var value = token.getClaimAsString(claim);
        return value == null ? null : value.replace("\0", "");
    }
}
