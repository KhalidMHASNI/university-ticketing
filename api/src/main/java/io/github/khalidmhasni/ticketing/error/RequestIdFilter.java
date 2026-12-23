package io.github.khalidmhasni.ticketing.error;

import java.io.IOException;
import java.util.UUID;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Puts the same id on the response and on every log line of the request. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class RequestIdFilter extends OncePerRequestFilter {

    static final String HEADER = "X-Request-Id";

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        var received = request.getHeader(HEADER);
        var id = response.getHeader(HEADER);
        if (id == null) {
            id = received != null && received.matches("[A-Za-z0-9._-]{1,64}") ? received : UUID.randomUUID().toString();
            response.setHeader(HEADER, id);
        }
        try (var ignored = MDC.putCloseable("requestId", id)) {
            chain.doFilter(request, response);
        }
    }

    /** Some errors are raised before the filters, and only the page that describes them passes through here. */
    @Override
    protected boolean shouldNotFilterErrorDispatch() {
        return false;
    }
}
