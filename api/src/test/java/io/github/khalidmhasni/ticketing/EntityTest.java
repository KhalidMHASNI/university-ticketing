package io.github.khalidmhasni.ticketing;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpMethod.DELETE;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

class EntityTest extends ApiTest {

    private static final String INSTITUTION = """
            {"nameFr": "Établissement Z", "nameAr": "المؤسسة ي", "nameEn": "Institution Z"}""";

    @Autowired
    private JdbcClient jdbc;

    @Test
    void entitiesAreListedInFrenchAlphabeticalOrder() {
        get("/api/entities", requester()).expectStatus().isOk().expectBody()
                .jsonPath("$[*].nameFr").value(List.class, names -> assertThat(names).containsSubsequence(
                        "Établissement A", "Établissement B", "Service central A", "Service central B"));
    }

    @Test
    void adminCreatesAndRenamesAnEntity() {
        post("/api/entities", admin(), INSTITUTION).expectStatus().isCreated().expectBody().json(INSTITUTION);
        var id = jdbc.sql("SELECT id FROM entity WHERE name_en = 'Institution Z'").query(UUID.class).single();

        var renamed = INSTITUTION.replace("Institution Z", "Institution Y");
        put("/api/entities/" + id, admin(), withVersion(renamed, 1)).expectStatus().isOk()
                .expectBody().json(renamed).jsonPath("$.id").isEqualTo(id.toString());
    }

    /** An example entity that an administrator has renamed, here in one language, is no longer an example. */
    @Test
    void onlyUntouchedExampleEntitiesGetAbstractNames() {
        OWNER.sql("CREATE DATABASE before_abstract_names").update();
        var database = new DriverManagerDataSource(
                POSTGRES.getJdbcUrl().replace("/" + POSTGRES.getDatabaseName(), "/before_abstract_names"),
                POSTGRES.getUsername(), POSTGRES.getPassword());
        var old = JdbcClient.create(database);
        Flyway.configure().dataSource(database).target("9").load().migrate();
        old.sql("""
                UPDATE entity SET name_ar = 'اسم آخر' WHERE id = (SELECT id FROM entity ORDER BY name_en LIMIT 1)
                """).update();
        var renamed = "SELECT name_en FROM entity WHERE name_ar = 'اسم آخر'";
        var name = old.sql(renamed).query(String.class).single();

        Flyway.configure().dataSource(database).load().migrate();

        assertThat(old.sql(renamed).query(String.class).single()).isEqualTo(name);
        assertThat(old.sql("SELECT name_ar FROM entity WHERE name_ar <> 'اسم آخر' ORDER BY name_en")
                .query(String.class).list())
                .containsExactly("المصلحة المركزية أ", "المصلحة المركزية ب", "المؤسسة ب");
    }

    @Test
    void anEntityIsDeletedOnlyWithoutPeopleAndTickets() {
        var id = newEntity();
        var user = UUID.randomUUID();
        get("/api/me", KEYCLOAK.token(user, "Demandeur A", "requester")).expectStatus().isOk();
        var path = "/api/entities/" + id;

        jdbc.sql("UPDATE app_user SET entity_id = ? WHERE id = ?").params(id, user).update();
        expectProblem(call(DELETE, path, admin(), null), CONFLICT);

        jdbc.sql("""
                INSERT INTO ticket (entity_id, requester_id, category, priority, subject, description, due_at)
                VALUES (?, ?, 'OTHER', 'LOW', 'Test', 'Test', now())
                """).params(id, user).update();
        jdbc.sql("UPDATE app_user SET entity_id = NULL WHERE id = ?").param(user).update();
        expectProblem(call(DELETE, path, admin(), null), CONFLICT);
        assertThat(audited(path)).isZero();

        jdbc.sql("DELETE FROM ticket WHERE entity_id = ?").param(id).update();
        call(DELETE, path, admin(), null).expectStatus().isNoContent();
        assertThat(audited(path)).isEqualTo(1);
        expectProblem(call(DELETE, path, admin(), null), NOT_FOUND);
    }

    @Test
    void theFirstStepsAreThoseThatWereDone() {
        var before = setup().get("unattached").asInt();
        var user = UUID.randomUUID();
        get("/api/me", KEYCLOAK.token(user, "Demandeur A", "requester")).expectStatus().isOk();
        assertThat(setup().get("unattached").asInt()).isEqualTo(before + 1);

        put("/api/entities/" + newEntity(), admin(), withVersion(INSTITUTION.replace("Institution Z", "Institution X"), 1))
                .expectStatus().isOk();
        jdbc.sql("UPDATE app_user SET entity_id = (SELECT id FROM entity LIMIT 1) WHERE id = ?").param(user).update();

        var setup = setup();
        assertThat(setup.get("unattached").asInt()).isEqualTo(before);
        assertThat(setup.get("entities").asBoolean()).isTrue();
        assertThat(setup.get("people").asBoolean()).isTrue();
        // Delivered with the database, so only a change counts
        for (var step : Map.of("calendar", "/api/calendar/%", "timeLimits", "/api/settings/sla", "article", "/api/articles%").entrySet()) {
            assertThat(setup.get(step.getKey()).asBoolean()).as(step.getKey()).isEqualTo(audited(step.getValue()) > 0);
        }
    }

    private JsonNode setup() {
        return get("/api/setup", admin()).expectStatus().isOk().expectBody(JsonNode.class).returnResult().getResponseBody();
    }

    private UUID newEntity() {
        return jdbc.sql("INSERT INTO entity (name_fr, name_ar, name_en) VALUES ('Test', 'Test', 'Test') RETURNING id")
                .query(UUID.class).single();
    }

    private int audited(String path) {
        return jdbc.sql("SELECT count(*) FROM audit_log WHERE path LIKE ?").param(path).query(Integer.class).single();
    }

    @Test
    void unknownEntityCannotBeRenamed() {
        expectProblem(put("/api/entities/" + UUID.randomUUID(), admin(), INSTITUTION), NOT_FOUND);
        expectProblem(put("/api/entities/not-a-uuid", admin(), INSTITUTION), BAD_REQUEST);
    }

    @ParameterizedTest
    @MethodSource
    void invalidNameIsRejected(String name) {
        var body = INSTITUTION.replace("\"المؤسسة ي\"", name);

        expectProblem(post("/api/entities", admin(), body), BAD_REQUEST);
        expectProblem(put("/api/entities/" + UUID.randomUUID(), admin(), body), BAD_REQUEST);
    }

    static Stream<String> invalidNameIsRejected() {
        return Stream.of("null", "\"  \"", "\"a\\u0000b\"", "\"" + "x".repeat(151) + "\"");
    }

    @Test
    void malformedJsonIsRejected() {
        expectProblem(post("/api/entities", admin(), "{"), BAD_REQUEST);
    }
}
