package io.github.khalidmhasni.ticketing;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;

import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;

class UserTest extends ApiTest {

    @Autowired
    private JdbcClient jdbc;

    private final UUID user = UUID.randomUUID();
    private final String token = KEYCLOAK.token(user, "Demandeur A", "requester");

    @Test
    void firstSignInCreatesAProfileWithoutEntity() {
        get("/api/me", token).expectStatus().isOk().expectBody().json("""
                {"id": "%s", "name": "Demandeur A", "email": "%s@example.org", "role": "REQUESTER", "entity": null}
                """.formatted(user, user));
    }

    @Test
    void anyRequestCreatesTheProfile() {
        get("/api/entities", token).expectStatus().isOk();

        assertThat(profileName()).isEqualTo("Demandeur A");
    }

    @Test
    void newTokenRefreshesTheProfileAndKeepsTheEntity() {
        get("/api/me", token);
        put(entityPath(user), admin(), attachment(anyEntity())).expectStatus().isOk();

        get("/api/me", KEYCLOAK.token(user, "Demandeur A bis", claims -> claims.claim("email", null), "agent"))
                .expectBody()
                .jsonPath("$.name").isEqualTo("Demandeur A bis")
                .jsonPath("$.email").isEqualTo(null)
                .jsonPath("$.role").isEqualTo("AGENT")
                .jsonPath("$.entity.id").isEqualTo(anyEntity().toString());
    }

    /** Every request saves the profile, so doing it for nothing would cost a disk write each time. */
    @Test
    void unchangedProfileIsNotWrittenAgain() {
        get("/api/me", token).expectStatus().isOk();
        get("/api/me", token).expectStatus().isOk();

        // The last transaction that changed or locked the row
        assertThat(jdbc.sql("SELECT xmax::text FROM app_user WHERE id = ?").param(user).query(String.class).single())
                .isEqualTo("0");
    }

    @Test
    void userWithoutANameIsShownByUsername() {
        get("/api/me", KEYCLOAK.token(user, null, claims -> claims.claim("preferred_username", "demandeur"), "requester"))
                .expectBody().jsonPath("$.name").isEqualTo("demandeur");
    }

    /** Repeated, because a single round often finishes its first insert before the other requests arrive. */
    @RepeatedTest(10)
    void simultaneousFirstRequestsAllSucceed() throws Exception {
        Callable<Void> firstRequest = () -> {
            get("/api/me", token).expectStatus().isOk();
            return null;
        };
        try (var executor = Executors.newFixedThreadPool(16)) {
            for (var result : executor.invokeAll(IntStream.range(0, 32).mapToObj(i -> firstRequest).toList())) {
                result.get();
            }
        }
    }

    @Test
    void adminAttachesAndDetachesAUser() {
        get("/api/me", token);

        put(entityPath(user), admin(), attachment(anyEntity())).expectStatus().isOk()
                .expectBody().jsonPath("$.entity.id").isEqualTo(anyEntity().toString());
        get("/api/me", token).expectBody().jsonPath("$.entity.nameEn").exists();

        put(entityPath(user), admin(), "{\"entityId\": null}").expectStatus().isOk()
                .expectBody().jsonPath("$.entity").isEqualTo(null);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"entityId\": \"00000000-0000-0000-0000-000000000000\"}", "{\"entityId\": \"not-a-uuid\"}",
            "{\"entityId\": \"\"}", "{\"entityId\": \" \"}", "{}", "null", "{"})
    void invalidAttachmentIsRejectedAndChangesNothing(String body) {
        get("/api/me", token);
        put(entityPath(user), admin(), attachment(anyEntity())).expectStatus().isOk();

        expectProblem(put(entityPath(user), admin(), body), BAD_REQUEST);
        get("/api/me", token).expectBody().jsonPath("$.entity.id").isEqualTo(anyEntity().toString());
    }

    @Test
    void unknownUserCannotBeAttached() {
        expectProblem(put(entityPath(UUID.randomUUID()), admin(), attachment(anyEntity())), NOT_FOUND);
        expectProblem(put("/api/users/not-a-uuid/entity", admin(), attachment(anyEntity())), BAD_REQUEST);
    }

    @Test
    void usersAreListedByName() {
        get("/api/me", KEYCLOAK.token(user, "Visiteur A", "requester"));
        get("/api/me", KEYCLOAK.token(UUID.randomUUID(), "Étudiant A", "requester"));

        get("/api/users", admin()).expectStatus().isOk().expectBody()
                .jsonPath("$[*].name").value(List.class, names -> assertThat(names).containsSubsequence("Étudiant A", "Visiteur A"));
    }

    @Test
    void agentsAndAdminsCanBeAssignedTickets() {
        var agent = UUID.randomUUID();
        var admin = UUID.randomUUID();
        get("/api/me", token);
        get("/api/me", KEYCLOAK.token(agent, "Agent", "agent"));
        get("/api/me", KEYCLOAK.token(admin, "Admin", "admin"));

        get("/api/agents", agent()).expectStatus().isOk().expectBody()
                .jsonPath("$[*].id").value(List.class, ids -> assertThat(ids)
                        .contains(agent.toString(), admin.toString())
                        .doesNotContain(user.toString()))
                .jsonPath("$[0].email").doesNotExist();
    }

    @Test
    void closedAccessTakesEffectAtOnceAndUntilItIsGivenBack() {
        var agent = KEYCLOAK.token(user, "Agent A", "agent");
        get("/api/me", agent).expectStatus().isOk();

        put(activePath(user), admin(), "{\"active\": false}").expectStatus().isOk().expectBody()
                .jsonPath("$.active").isEqualTo(false)
                .jsonPath("$.role").isEqualTo(null);
        for (var path : List.of("/api/me", "/api/tickets", "/api/unknown")) {
            expectProblem(get(path, agent), FORBIDDEN);
        }
        expectNoAgent();

        put(activePath(user), admin(), "{\"active\": true}").expectStatus().isOk();
        get("/api/me", agent).expectStatus().isOk().expectBody().jsonPath("$.role").isEqualTo("AGENT");
    }

    @Test
    void whoeverHasNoRoleAnyMoreIsNoAgent() {
        get("/api/me", KEYCLOAK.token(user, "Agent A", "agent")).expectStatus().isOk();

        expectProblem(get("/api/me", KEYCLOAK.token(user, "Agent A", "offline_access")), FORBIDDEN);
        expectNoAgent();

        get("/api/me", KEYCLOAK.token(user, "Agent A", "agent")).expectStatus().isOk()
                .expectBody().jsonPath("$.role").isEqualTo("AGENT");
    }

    @Test
    void strangerWithoutARoleGetsNoProfile() {
        expectProblem(get("/api/me", KEYCLOAK.token(user, "Agent A")), FORBIDDEN);
        assertThat(jdbc.sql("SELECT count(*) FROM app_user WHERE id = ?").param(user).query(Long.class).single()).isZero();
    }

    @Test
    void nobodyClosesTheirOwnAccess() {
        var admin = KEYCLOAK.token(user, "Administrateur A", "admin");
        expectProblem(put(activePath(user), admin, "{\"active\": false}"), CONFLICT);
        expectProblem(put(activePath(user), admin(), "{}"), BAD_REQUEST);
        expectProblem(put(activePath(UUID.randomUUID()), admin(), "{\"active\": false}"), NOT_FOUND);
        get("/api/me", admin).expectStatus().isOk();
    }

    @Test
    void openTicketsOfAnAgentWhoLeavesArePassedOn() {
        var successor = UUID.randomUUID();
        var successorToken = KEYCLOAK.token(successor, "Agent B", "agent");
        get("/api/me", KEYCLOAK.token(user, "Agent A", "agent")).expectStatus().isOk();
        get("/api/me", successorToken).expectStatus().isOk();
        var requester = UUID.randomUUID();
        get("/api/me", KEYCLOAK.token(requester, "Demandeur A", "requester")).expectStatus().isOk();
        var numbers = jdbc.sql("""
                INSERT INTO ticket (entity_id, requester_id, assignee_id, category, priority, status, subject, description, due_at)
                SELECT :entity, :requester, :agent, 'OTHER', 'LOW', status, 's', 'd', now() + interval '1 day'
                FROM unnest(ARRAY['NEW', 'IN_PROGRESS', 'WAITING', 'RESOLVED', 'CLOSED']) AS status RETURNING number""")
                .param("entity", anyEntity()).param("requester", requester).param("agent", user)
                .query(Long.class).list();
        put(activePath(user), admin(), "{\"active\": false}").expectStatus().isOk()
                .expectBody().jsonPath("$.openTickets").isEqualTo(3);

        get("/api/workload", admin()).expectStatus().isOk().expectBody()
                .jsonPath("$[?(@.person.id == '%s')].agent".formatted(user)).isEqualTo(false)
                .jsonPath("$[?(@.person.id == '%s')].open".formatted(user)).isEqualTo(2)
                .jsonPath("$[?(@.person.id == '%s')].waiting".formatted(user)).isEqualTo(1);
        get("/api/workload/tickets?assignee=" + user, admin()).expectBody().jsonPath("$.length()").isEqualTo(3);
        var move = "{\"from\": \"%s\", \"to\": \"%s\", \"numbers\": %s}";
        // Nobody without access gets tickets, whoever they are taken from
        expectProblem(post("/api/workload/moves", admin(), move.formatted(successor, user, numbers)), BAD_REQUEST);
        post("/api/workload/moves", admin(), move.formatted(user, successor, numbers)).expectStatus().isOk()
                .expectBody().jsonPath("$.count").isEqualTo(3);

        assertThat(jdbc.sql("SELECT status FROM ticket WHERE assignee_id = ? ORDER BY number").param(successor)
                .query(String.class).list()).containsExactly("NEW", "IN_PROGRESS", "WAITING");
        get("/api/tickets/" + numbers.getFirst(), successorToken).expectBody()
                .jsonPath("$.assignee.name").isEqualTo("Agent B")
                .jsonPath("$.history[0].type").isEqualTo("ASSIGNEE")
                .jsonPath("$.history[0].from").isEqualTo("Agent A")
                .jsonPath("$.history[0].to").isEqualTo("Agent B");
        get("/api/notifications", successorToken).expectBody()
                .jsonPath("$[?(@.type == 'ASSIGNED')].ticketNumber").value(List.class, told -> assertThat(told).hasSize(3));
    }

    private void expectNoAgent() {
        get("/api/agents", agent()).expectBody()
                .jsonPath("$[*].id").value(List.class, ids -> assertThat(ids).doesNotContain(user.toString()));
        get("/api/users", admin()).expectBody()
                .jsonPath("$[?(@.id == '%s')].role".formatted(user)).value(List.class, roles -> assertThat(roles).containsOnlyNulls());
    }

    private static String activePath(UUID user) {
        return "/api/users/%s/active".formatted(user);
    }

    private String profileName() {
        return jdbc.sql("SELECT name FROM app_user WHERE id = ?").param(user).query(String.class).single();
    }

    private UUID anyEntity() {
        return jdbc.sql("SELECT id FROM entity WHERE name_en = 'Institution A'").query(UUID.class).single();
    }

    private static String entityPath(UUID user) {
        return "/api/users/%s/entity".formatted(user);
    }

    private static String attachment(UUID entity) {
        return "{\"entityId\": \"%s\"}".formatted(entity);
    }
}
