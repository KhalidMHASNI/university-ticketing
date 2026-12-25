package io.github.khalidmhasni.ticketing;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.FORBIDDEN;

/** Requests that no client of ours sends. */
class AbuseTest extends ApiTest {

    @ParameterizedTest
    @ValueSource(strings = {"/api/users/", "//api/users", "/api//users", "/api/./users", "/api/me/../users",
            "/api/%75sers", "/api%2Fusers", "/api/me/%2e%2e/users", "/api/me/..%2fusers", "/api/users;a=b", "/API/users",
            "/api/users%00", "/api/users%20", "/api/users.json", "/api%5Cusers", "/api/%2575sers"})
    void noSpellingOfAnAdminPathGetsPastTheRole(String path) {
        for (var method : new HttpMethod[] {HttpMethod.GET, HttpMethod.HEAD}) {
            callRaw(method, path, requester()).expectStatus().value(status -> assertThat(status).isIn(400, 403, 404))
                    .expectHeader().contentType(MediaType.APPLICATION_PROBLEM_JSON)
                    .expectHeader().exists("X-Request-Id");
        }
    }

    @Test
    void methodCannotBeOverridden() {
        var response = RestTestClient.bindToServer().baseUrl("http://localhost:" + port).build()
                .post().uri("/api/tickets/0?_method=GET").header("X-HTTP-Method-Override", "GET")
                .headers(headers -> headers.setBearerAuth(agent())).exchange();

        response.expectStatus().isEqualTo(405);
    }

    @Test
    void strangeJsonIsRejected() {
        var names = "\"nameAr\": \"x\", \"nameEn\": \"x\", \"nameFr\": ";
        expectProblem(post("/api/entities", admin(), "{" + names + "\"a\", \"nameFr\": \"b\"}"), BAD_REQUEST);
        expectProblem(post("/api/entities", admin(), "{\"x\": " + "[".repeat(100_000)), BAD_REQUEST);
        expectProblem(post("/api/entities", admin(), "{" + names + "\"\\u0000\"}"), BAD_REQUEST);
    }

    @Test
    void strangeClaimsAreNotAnError() {
        var id = UUID.randomUUID();
        expectProblem(get("/api/me", KEYCLOAK.token(id, "Demandeur A", claims -> claims.claim("realm_access", "admin"))), FORBIDDEN);
        get("/api/me", KEYCLOAK.token(id, "Deman\0deur A", claims -> claims.claim("email", "\0"), "requester"))
                .expectStatus().isOk().expectBody().jsonPath("$.name").isEqualTo("Demandeur A");
    }

    /** Before the token is checked, form bodies must not be read into memory: Spring's own filter for that is off. */
    @Test
    void formBodyOfAStrangerIsNotRead() {
        RestTestClient.bindToServer().baseUrl("http://localhost:" + port).build()
                .put().uri("/api/me?probe=1").contentType(MediaType.APPLICATION_FORM_URLENCODED).body("a=%zz")
                .exchange().expectStatus().isUnauthorized();
    }

    @Test
    @ExtendWith(OutputCaptureExtension.class)
    void logsNameTheRequestAndNotTheData(CapturedOutput output) {
        var userId = UUID.randomUUID();
        get("/api/me", KEYCLOAK.token(userId, "Demandeur A", "requester")).expectStatus().isOk();
        var unknownEntity = UUID.randomUUID();

        var response = put("/api/users/%s/entity".formatted(userId), admin(), "{\"entityId\": \"%s\"}".formatted(unknownEntity));

        expectProblem(response, BAD_REQUEST);
        assertThat(output).contains("[" + response.returnResult(String.class).getResponseHeaders().getFirst("X-Request-Id") + "]")
                .contains("rejected by the database").doesNotContain(unknownEntity.toString());
    }
}
