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

    /** The allowed calls answer 200, or 400 for the empty body, or 404 for what is missing: all are past the role check. */
    @ParameterizedTest
    @CsvSource({
            "GET,  /api/me,                     requester agent admin",
            "GET,  /api/entities,               requester agent admin",
            "POST, /api/entities,               admin",
            "PUT,  /api/entities/{id},          admin",
            "DELETE, /api/entities/{id},        admin",
            "GET,  /api/setup,                  admin",
            "GET,  /api/users,                  admin",
            "PUT,  /api/users/{id}/entity,      admin",
            "PUT,  /api/users/{id}/active,      admin",
            "GET,  /api/agents,                 agent admin",
            "GET,  /api/requesters?q=x,         agent admin",
            "GET,  /api/requesters/{id},        agent admin",
            "POST, /api/requesters/{id}/tickets, agent admin",
            "GET,  /api/tickets,                requester agent admin",
            "GET,  /api/tickets/export,         agent admin",
            "POST, /api/tickets,                requester",
            "GET,  /api/tickets/0,              requester agent admin",
            "POST, /api/tickets/0/messages,     requester agent admin",
            "PUT,  /api/tickets/0/status,       requester agent admin",
            "PUT,  /api/tickets/0/assignee,     agent admin",
            "POST, /api/tickets/0/linked,       agent admin",
            "DELETE, /api/tickets/0/main,       agent admin",
            "GET,  /api/templates,              agent admin",
            "POST, /api/templates,              admin",
            "PUT,  /api/templates/{id},         admin",
            "DELETE, /api/templates/{id},       admin",
            "GET,  /api/announcements,          requester agent admin",
            "POST, /api/announcements,          admin",
            "PUT,  /api/announcements/{id},     admin",
            "DELETE, /api/announcements/{id},   admin",
            "POST, /api/announcements/{id}/tickets, requester",
            "GET,  /api/services,               requester agent admin",
            "POST, /api/services,               admin",
            "PUT,  /api/services/{id},          admin",
            "GET,  /api/articles,               requester agent admin",
            "POST, /api/articles,               admin",
            "PUT,  /api/articles/{id},          admin",
            "DELETE, /api/articles/{id},        admin",
            "PUT,  /api/tickets/0/classification, agent admin",
            "PUT,  /api/tickets/0/needed-on,    agent admin",
            "GET,  /api/calendar,               requester agent admin",
            "PUT,  /api/calendar/schedule,      admin",
            "PUT,  /api/calendar/periods,       admin",
            "PUT,  /api/calendar/days-off,      admin",
            "GET,  /api/settings/sla,           agent admin",
            "PUT,  /api/settings/sla,           admin",
            "GET,  /api/settings/follow-up,     agent admin",
            "PUT,  /api/settings/follow-up,     admin",
            "GET,  /api/stats,                  requester agent admin",
            "GET,  /api/audit,                  admin",
            "GET,  /api/tickets/0/article-draft, agent admin",
            "POST, /api/tickets/0/article-proposal, agent admin",
            "GET,  /api/article-proposals,      admin",
            "GET,  /api/workload,               admin",
            "GET,  /api/workload/tickets,       admin",
            "POST, /api/workload/moves,         admin",
            "DELETE, /api/article-proposals/{id}, admin",
            "PUT,  /api/articles/{id}/feedback, requester agent admin",
            "GET,  /api/article-feedback,       admin",
            "POST, /api/missed-searches,        requester agent admin",
            "GET,  /api/missed-searches,        admin",
            "DELETE, /api/missed-searches/{id}, admin",
    })
    void endpointIsOpenToTheseRolesOnly(String method, String path, String allowed) {
        for (var role : List.of("requester", "agent", "admin", "offline_access")) {
            var token = KEYCLOAK.token(UUID.randomUUID(), "Role Test", role);
            var body = List.of("GET", "DELETE").contains(method) ? null : "{}";
            var target = path.replace("{id}", UUID.randomUUID().toString());
            var response = call(HttpMethod.valueOf(method), target, token, body);

            if (List.of(allowed.split(" ")).contains(role)) {
                response.expectStatus().value(status -> assertThat(status).as(role)
                        .isIn(body == null ? List.of(200, 404) : List.of(400)));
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
    void headIsAllowedWhereGetIs() {
        call(HttpMethod.HEAD, "/api/entities", requester(), null).expectStatus().isOk();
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
