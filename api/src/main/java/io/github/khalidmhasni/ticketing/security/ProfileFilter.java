package io.github.khalidmhasni.ticketing.security;

import java.io.IOException;
import java.util.UUID;
import java.util.stream.Stream;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

import io.github.khalidmhasni.ticketing.user.Role;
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
            Role.of(token).ifPresent(role -> users.save(
                    UUID.fromString(token.getSubject()), displayName(token), text(token, "email"), role));
        }
        chain.doFilter(request, response);
    }

    /** Keycloak leaves out the name of a user who has neither first nor last name. */
    private static String displayName(Jwt token) {
        return Stream.of("name", "preferred_username")
                .map(claim -> text(token, claim))
                .filter(name -> name != null && !name.isBlank())
                .findFirst()
                .orElseGet(token::getSubject);
    }

    /** PostgreSQL cannot store the character 0. */
    private static String text(Jwt token, String claim) {
        var value = token.getClaimAsString(claim);
        return value == null ? null : value.replace("\0", "");
    }
}
