package io.github.khalidmhasni.ticketing.security;

import java.io.IOException;
import java.time.Clock;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

import io.github.khalidmhasni.ticketing.error.Problems;

/** Limits each signed-in user. Requests without a valid token end at the 401, which SecurityConfig limits by address. */
class RateLimitFilter extends OncePerRequestFilter {

    private static final RequestMatcher COSTLY = new OrRequestMatcher(
            PathPatternRequestMatcher.pathPattern("/api/tickets/export"),
            PathPatternRequestMatcher.pathPattern(HttpMethod.POST, "/api/tickets/{number}/attachments"),
            // Reads only: asking for a parameter of a POST would read its body.
            request -> Set.of("GET", "HEAD").contains(request.getMethod())
                    && request.getParameter("q") != null);

    private final RateLimiter all;
    private final RateLimiter costly;
    private final int maxConcurrent;
    private final Map<String, Integer> running = new ConcurrentHashMap<>();

    RateLimitFilter(RateLimits limits, Clock clock) {
        all = new RateLimiter(limits.perUser(), clock);
        costly = new RateLimiter(limits.costlyPerUser(), clock);
        maxConcurrent = limits.concurrentPerUser();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (!(SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken token)) {
            chain.doFilter(request, response);
            return;
        }
        var user = token.getName();
        var wait = all.secondsToWait(user);
        if (wait == 0 && COSTLY.matches(request)) {
            wait = costly.secondsToWait(user);
        }
        if (wait > 0) {
            Problems.write(response, HttpStatus.TOO_MANY_REQUESTS, wait);
            return;
        }
        try {
            // Otherwise one user who sends bodies very slowly could hold every thread.
            if (running.merge(user, 1, Integer::sum) > maxConcurrent) {
                Problems.write(response, HttpStatus.TOO_MANY_REQUESTS, 1);
            } else {
                chain.doFilter(request, response);
            }
        } finally {
            running.computeIfPresent(user, (key, count) -> count == 1 ? null : count - 1);
        }
    }
}
