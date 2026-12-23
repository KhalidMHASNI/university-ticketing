package io.github.khalidmhasni.ticketing;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.web.server.LocalManagementPort;
import org.springframework.http.HttpMethod;
import org.springframework.test.web.servlet.client.RestTestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.METHOD_NOT_ALLOWED;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.HttpStatus.UNAUTHORIZED;

/** Health probes, and errors that do not depend on one endpoint. */
class HttpTest extends ApiTest {

    @LocalManagementPort
    private int managementPort;

    @ParameterizedTest
    @ValueSource(strings = {"/livez", "/readyz"})
    void probesAreOpen(String path) {
        get(path, null).expectStatus().isOk().expectBody().json("{\"status\": \"UP\"}");
    }

    @ParameterizedTest
    @ValueSource(strings = {"/actuator", "/actuator/health", "/actuator/health/readiness", "/actuator/prometheus"})
    void managementEndpointsAreNotOnTheMainPort(String path) {
        expectProblem(get(path, null), UNAUTHORIZED);
        expectProblem(get(path, admin()), NOT_FOUND);
    }

    @Test
    void managementPortServesHealthAndMetricsOnly() {
        get("/api/entities", requester()).expectStatus().isOk();
        var management = RestTestClient.bindToServer().baseUrl("http://localhost:" + managementPort).build();

        management.get().uri("/actuator/health/readiness").exchange().expectStatus().isOk();
        management.get().uri("/actuator/prometheus").exchange().expectStatus().isOk().expectBody(String.class)
                .value(metrics -> assertThat(metrics).contains("http_server_requests", "uri=\"/api/entities\""));
        management.get().uri("/actuator/env").exchange().expectStatus().value(status -> assertThat(status).isNotEqualTo(200));
        management.get().uri("/api/entities").exchange().expectStatus().value(status -> assertThat(status).isNotEqualTo(200));
    }

    @Test
    void everyResponseHasSecurityHeadersAndNamesNoSoftware() {
        for (var response : List.of(get("/api/entities", requester()), get("/api/me", null), get("/livez", null))) {
            response.expectHeader().valueEquals("X-Content-Type-Options", "nosniff")
                    .expectHeader().valueEquals("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
                    .expectHeader().valueEquals("Referrer-Policy", "no-referrer")
                    .expectHeader().exists("X-Request-Id")
                    .expectHeader().doesNotExist("Server");
        }
    }

    @Test
    void requestIdIsKeptOnlyWhenHarmless() {
        assertThat(requestIdFor("web-1234.abc")).isEqualTo("web-1234.abc");
        assertThat(requestIdFor("x\" level=ERROR forged")).matches("[0-9a-f-]{36}");
        assertThat(requestIdFor("a".repeat(65))).matches("[0-9a-f-]{36}");
    }

    private String requestIdFor(String sent) {
        return RestTestClient.bindToServer().baseUrl("http://localhost:" + port).build()
                .get().uri("/livez").header("X-Request-Id", sent).exchange()
                .returnResult(String.class).getResponseHeaders().getFirst("X-Request-Id");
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
