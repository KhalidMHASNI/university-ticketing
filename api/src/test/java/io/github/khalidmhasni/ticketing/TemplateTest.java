package io.github.khalidmhasni.ticketing;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpMethod.DELETE;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

class TemplateTest extends ApiTest {

    private static final String CLOSING = """
            {"title": "Équipement  livré", "body": "  <b>Bonjour</b>,\\n\\nشكرا 🖨 %_\\\\ \\n"}""";

    @Test
    void adminManagesWhatAgentsRead() {
        var created = post("/api/templates", admin(), CLOSING).expectStatus().isCreated()
                .expectBody(JsonNode.class).returnResult().getResponseBody();
        var path = "/api/templates/" + created.get("id").asString();
        assertThat(created.get("body").asString()).isEqualTo("  <b>Bonjour</b>,\n\nشكرا 🖨 %_\\ \n");
        get("/api/templates", agent()).expectStatus().isOk().expectBody()
                .jsonPath("$[*].title").value(List.class, titles -> assertThat(titles).containsSubsequence(
                        "Demande de précisions", "Équipement  livré", "Prise en charge de la demande"));

        var changed = CLOSING.replace("livré", "remplacé");
        put(path, admin(), withVersion(changed, 1)).expectStatus().isOk()
                .expectBody().json(changed).jsonPath("$.id").isEqualTo(created.get("id").asString());

        call(DELETE, path, admin(), null).expectStatus().isNoContent();
        expectProblem(call(DELETE, path, admin(), null), NOT_FOUND);
        expectProblem(put(path, admin(), changed), NOT_FOUND);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"body\": \"b\"}", "{\"title\": \" \", \"body\": \"b\"}", "{\"title\": \"t\", \"body\": \"\\n\"}",
            "{\"title\": \"t\", \"body\": \"a\\u0000b\"}"})
    void invalidTemplateIsRejected(String body) {
        expectInvalid(body);
    }

    @Test
    void tooLongTemplateIsRejected() {
        expectInvalid("{\"title\": \"%s\", \"body\": \"b\"}".formatted("x".repeat(101)));
        expectInvalid("{\"title\": \"t\", \"body\": \"%s\"}".formatted("x".repeat(5001)));
    }

    private void expectInvalid(String body) {
        expectProblem(post("/api/templates", admin(), body), BAD_REQUEST);
        expectProblem(put("/api/templates/" + UUID.randomUUID(), admin(), body), BAD_REQUEST);
    }
}
