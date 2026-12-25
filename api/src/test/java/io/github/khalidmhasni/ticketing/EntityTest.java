package io.github.khalidmhasni.ticketing;

import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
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
        jdbc.sql("CREATE DATABASE before_abstract_names").update();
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
