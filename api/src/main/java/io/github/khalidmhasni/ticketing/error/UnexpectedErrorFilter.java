package io.github.khalidmhasni.ticketing.error;

import java.io.IOException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationServiceException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.web.filter.OncePerRequestFilter;

/** The last resort, around the security filters too: 503 when Keycloak or the database is out of reach, else 500. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
class UnexpectedErrorFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(UnexpectedErrorFilter.class);

    private static final int RETRY_AFTER_SECONDS = 5;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        try {
            chain.doFilter(request, response);
        } catch (ServletException | RuntimeException exception) {
            if (response.isCommitted()) {
                throw exception;
            }
            response.resetBuffer();
            var outage = findOutage(exception);
            if (outage == null) {
                log.error("Unexpected error", exception);
                Problems.write(response, HttpStatus.INTERNAL_SERVER_ERROR);
            } else {
                log.warn("Keycloak or the database is unavailable: {}", outage.toString());
                Problems.write(response, HttpStatus.SERVICE_UNAVAILABLE, RETRY_AFTER_SECONDS);
            }
        }
    }

    private static Throwable findOutage(Throwable exception) {
        for (var cause = exception; cause != null; cause = cause.getCause()) {
            if (cause instanceof AuthenticationServiceException || cause instanceof DataAccessResourceFailureException
                    || cause instanceof TransientDataAccessException
                    || cause instanceof CannotCreateTransactionException) {
                return cause;
            }
        }
        return null;
    }
}
