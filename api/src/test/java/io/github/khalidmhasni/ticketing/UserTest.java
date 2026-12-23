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
import static org.springframework.http.HttpStatus.NOT_FOUND;

class UserTest extends ApiTest {

    @Autowired
    private JdbcClient jdbc;

    private final UUID user = UUID.randomUUID();
    private final String token = KEYCLOAK.token(user, "Amina", "requester");

    @Test
    void firstSignInCreatesAProfileWithoutEntity() {
        get("/api/me", token).expectStatus().isOk().expectBody().json("""
                {"id": "%s", "name": "Amina", "email": "%s@example.org", "role": "REQUESTER", "entity": null}
                """.formatted(user, user));
    }

    @Test
    void anyRequestCreatesTheProfile() {
        get("/api/entities", token).expectStatus().isOk();

        assertThat(profileName()).isEqualTo("Amina");
    }

    @Test
    void newTokenRefreshesTheProfileAndKeepsTheEntity() {
        get("/api/me", token);
        put(entityPath(user), admin(), attachment(anyEntity())).expectStatus().isOk();

        get("/api/me", KEYCLOAK.token(user, "Amina B.", claims -> claims.claim("email", null), "agent"))
                .expectBody()
                .jsonPath("$.name").isEqualTo("Amina B.")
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
        get("/api/me", KEYCLOAK.token(user, null, claims -> claims.claim("preferred_username", "amina"), "requester"))
                .expectBody().jsonPath("$.name").isEqualTo("amina");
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
        get("/api/me", KEYCLOAK.token(user, "Zineb", "requester"));
        get("/api/me", KEYCLOAK.token(UUID.randomUUID(), "Émile", "requester"));

        get("/api/users", admin()).expectStatus().isOk().expectBody()
                .jsonPath("$[*].name").value(List.class, names -> assertThat(names).containsSubsequence("Émile", "Zineb"));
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

    private String profileName() {
        return jdbc.sql("SELECT name FROM app_user WHERE id = ?").param(user).query(String.class).single();
    }

    private UUID anyEntity() {
        return jdbc.sql("SELECT id FROM entity WHERE name_en = 'Faculty of Sciences'").query(UUID.class).single();
    }

    private static String entityPath(UUID user) {
        return "/api/users/%s/entity".formatted(user);
    }

    private static String attachment(UUID entity) {
        return "{\"entityId\": \"%s\"}".formatted(entity);
    }
}
