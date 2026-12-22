package io.github.khalidmhasni.ticketing;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.FORBIDDEN;

class RoleTest extends ApiTest {

    /** The allowed calls answer 200, or 400 because the body is empty: both are past the role check. */
    @ParameterizedTest
    @CsvSource({
            "GET,  /api/me,                requester agent admin",
            "GET,  /api/entities,          requester agent admin",
            "POST, /api/entities,          admin",
            "PUT,  /api/entities/{id},     admin",
            "GET,  /api/users,             admin",
            "PUT,  /api/users/{id}/entity, admin",
            "GET,  /api/agents,            agent admin",
    })
    void endpointIsOpenToTheseRolesOnly(String method, String path, String allowed) {
        for (var role : List.of("requester", "agent", "admin", "offline_access")) {
            var token = KEYCLOAK.token(UUID.randomUUID(), "Role Test", role);
            var body = method.equals("GET") ? null : "{}";
            var response = call(HttpMethod.valueOf(method), path.replace("{id}", UUID.randomUUID().toString()), token, body);

            if (List.of(allowed.split(" ")).contains(role)) {
                response.expectStatus().value(status -> assertThat(status).as(role).isEqualTo(body == null ? 200 : 400));
            } else {
                expectProblem(response, FORBIDDEN);
            }
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/me", "/api/unknown", "/unknown"})
    void tokenWithoutRolesIsForbiddenEverywhere(String path) {
        expectProblem(get(path, KEYCLOAK.token(UUID.randomUUID(), "No Roles")), FORBIDDEN);
        expectProblem(get(path, KEYCLOAK.token(UUID.randomUUID(), "No Claim",
                claims -> claims.claim("realm_access", null))), FORBIDDEN);
    }

    @Test
    void highestRoleWins() {
        get("/api/me", KEYCLOAK.token(UUID.randomUUID(), "All Roles", "agent", "admin", "requester"))
                .expectBody().jsonPath("$.role").isEqualTo("ADMIN");
    }

    @Test
    void roleComesFromTheTokenAndNotFromTheProfile() {
        var user = UUID.randomUUID();
        get("/api/users", KEYCLOAK.token(user, "Former Admin", "admin")).expectStatus().isOk();

        expectProblem(get("/api/users", KEYCLOAK.token(user, "Former Admin", "requester")), FORBIDDEN);
    }
}
