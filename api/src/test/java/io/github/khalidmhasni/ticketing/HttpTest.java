package io.github.khalidmhasni.ticketing;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.METHOD_NOT_ALLOWED;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.HttpStatus.UNAUTHORIZED;

/** Health probes, and errors that do not depend on one endpoint. */
class HttpTest extends ApiTest {

    @ParameterizedTest
    @ValueSource(strings = {"/actuator/health/liveness", "/actuator/health/readiness"})
    void probesAreOpen(String path) {
        get(path, null).expectStatus().isOk().expectBody().json("{\"status\": \"UP\"}");
    }

    @ParameterizedTest
    @ValueSource(strings = {"/actuator", "/actuator/health", "/actuator/health/db", "/actuator/env", "/actuator/metrics"})
    void otherActuatorEndpointsAreClosed(String path) {
        expectProblem(get(path, null), UNAUTHORIZED);
        expectProblem(get(path, admin()), FORBIDDEN);
    }

    @Test
    void unknownRouteIsHiddenFromStrangersOnly() {
        expectProblem(get("/api/unknown", null), UNAUTHORIZED);
        expectProblem(get("/api/unknown", requester()), NOT_FOUND);
    }

    @Test
    void unsupportedMethodIsRejected() {
        expectProblem(call(HttpMethod.DELETE, "/api/me", requester(), null), METHOD_NOT_ALLOWED);
    }

    @Test
    void hugeBodyIsRejected() {
        expectProblem(post("/api/tickets", requester(), """
                {"category": "OTHER", "priority": "LOW", "subject": "Test", "description": "Test", "ignored": "%s"}"""
                .formatted("x".repeat(2_000_000))), BAD_REQUEST);
    }

    /** The firewall of Spring Security refuses this path before Spring MVC sees it. */
    @Test
    void errorOutsideSpringMvcIsAProblemToo() {
        expectProblem(get("/api/me;a=b", requester()), BAD_REQUEST);
    }
}
