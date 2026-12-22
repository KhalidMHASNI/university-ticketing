package io.github.khalidmhasni.ticketing;

import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

class EntityTest extends ApiTest {

    private static final String LAW = """
            {"nameFr": "Faculté de Droit", "nameAr": "كلية الحقوق", "nameEn": "Faculty of Law"}""";

    @Autowired
    private JdbcClient jdbc;

    @Test
    void entitiesAreListedInFrenchAlphabeticalOrder() {
        get("/api/entities", requester()).expectStatus().isOk().expectBody()
                .jsonPath("$[*].nameFr").value(List.class, names -> assertThat(names).containsSubsequence(
                        "Bibliothèque universitaire", "École Supérieure de Technologie", "Faculté des Sciences"));
    }

    @Test
    void adminCreatesAndRenamesAnEntity() {
        post("/api/entities", admin(), LAW).expectStatus().isCreated().expectBody().json(LAW);
        var id = jdbc.sql("SELECT id FROM entity WHERE name_en = 'Faculty of Law'").query(UUID.class).single();

        var renamed = LAW.replace("Faculty of Law", "Law School");
        put("/api/entities/" + id, admin(), renamed).expectStatus().isOk()
                .expectBody().json(renamed).jsonPath("$.id").isEqualTo(id.toString());
    }

    @Test
    void unknownEntityCannotBeRenamed() {
        expectProblem(put("/api/entities/" + UUID.randomUUID(), admin(), LAW), NOT_FOUND);
        expectProblem(put("/api/entities/not-a-uuid", admin(), LAW), BAD_REQUEST);
    }

    @ParameterizedTest
    @MethodSource
    void invalidNameIsRejected(String name) {
        var body = LAW.replace("\"كلية الحقوق\"", name);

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
