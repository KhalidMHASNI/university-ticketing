package io.github.khalidmhasni.ticketing;

import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/** The catalogue, and the tickets opened from it. */
class ServiceTest extends ApiTest {

    private static final String SERVICE = """
            {"nameFr": "Prêt", "nameAr": "إعارة", "nameEn": "Loan",
             "descriptionFr": "Un prêt", "descriptionAr": "إعارة جهاز", "descriptionEn": "A loan",
             "hintFr": "La date\\nLa durée", "hintAr": "التاريخ\\nالمدة", "hintEn": "The date\\nHow long",
             "category": "HARDWARE", "priority": "LOW", "icon": "OTHER", "position": 1000, "active": true}""";

    @Autowired
    private JdbcClient jdbc;

    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Demandeur A", "requester");

    @Test
    void theFirstServicesAreThereForEverybodyInOrder() {
        for (var token : List.of(requester, agent(), admin())) {
            assertThat(names(list("", token))).containsSubsequence("Compte et messagerie", "Wi-Fi et réseau du campus",
                    "Plateforme d’apprentissage en ligne", "Application de scolarité", "Examens numériques",
                    "Visioconférence", "Matériel informatique", "Logiciels", "Site web", "Impression");
        }
    }

    @Test
    void onlyAdminsSeeAServiceThatIsSwitchedOff() {
        var created = json(post("/api/services", admin(), SERVICE).expectStatus().isCreated());
        var id = created.get("id").asString();
        assertThat(created.get("hintFr").asString()).isEqualTo("La date\nLa durée");
        assertThat(ids(list("", requester))).contains(id);

        var off = SERVICE.replace("true", "false").replace("1000", "0").replace("OTHER", "VIDEO");
        put("/api/services/" + id, admin(), withVersion(off, 1)).expectStatus().isOk()
                .expectBody().json(off).jsonPath("$.id").isEqualTo(id);

        for (var token : List.of(requester, agent())) {
            assertThat(ids(list("", token))).isNotEmpty().doesNotContain(id);
            assertThat(ids(list("?all=true", token))).isNotEmpty().doesNotContain(id);
        }
        assertThat(ids(list("", admin()))).doesNotContain(id);
        assertThat(ids(list("?all=true", admin()))).contains(id);
        expectProblem(put("/api/services/" + UUID.randomUUID(), admin(), SERVICE), NOT_FOUND);
    }

    @Test
    void ticketKeepsItsServiceButNoNewOneCanAskForItOnceSwitchedOff() {
        attach();
        var id = json(post("/api/services", admin(), SERVICE)).get("id").asString();

        // The category and the priority of the service are only suggestions
        var ticket = json(open("\"" + id + "\"").expectStatus().isCreated());
        assertThat(ticket.get("service").toString()).isEqualTo(
                "{\"id\":\"%s\",\"nameFr\":\"Prêt\",\"nameAr\":\"إعارة\",\"nameEn\":\"Loan\",\"icon\":\"OTHER\"}".formatted(id));
        assertThat(ticket.get("category").asString()).isEqualTo("OTHER");
        assertThat(ticket.get("priority").asString()).isEqualTo("HIGH");

        put("/api/services/" + id, admin(), withVersion(SERVICE.replace("true", "false"), 1)).expectStatus().isOk();
        assertThat(json(get("/api/tickets/" + ticket.get("number"), requester)).get("service"))
                .isEqualTo(ticket.get("service"));
        assertThat(json(get("/api/tickets?serviceId=" + id, requester)).get("items").get(0).get("service"))
                .isEqualTo(ticket.get("service"));
        // The same answer for both, so that nobody learns which services were switched off
        var refused = expectProblem(open("\"" + id + "\""), BAD_REQUEST).returnResult().getResponseBody();
        var unknown = expectProblem(open("\"" + UUID.randomUUID() + "\""), BAD_REQUEST).returnResult().getResponseBody();
        assertThat(new String(refused)).isEqualTo(new String(unknown));
        expectProblem(open("\"\""), BAD_REQUEST);
        assertThat(json(get("/api/tickets", requester)).get("totalItems").asLong()).isEqualTo(1);
    }

    @Test
    void ticketsAreFilteredByServiceInTheListAndTheExport() {
        var entity = attach();
        var id = json(post("/api/services", admin(), SERVICE.replace("Loan", "=Loan"))).get("id").asString();
        var with = json(open("\"" + id + "\"").expectStatus().isCreated()).get("number").asLong();
        var without = json(open("null").expectStatus().isCreated());
        assertThat(without.get("service").isNull()).isTrue();

        for (var token : List.of(requester, agent())) {
            var page = json(get("/api/tickets?entityId=%s&serviceId=%s".formatted(entity, id), token));
            assertThat(page.get("totalItems").asLong()).isEqualTo(1);
            assertThat(page.get("items").get(0).get("number").asLong()).isEqualTo(with);
        }
        assertThat(json(get("/api/tickets?serviceId=", requester)).get("totalItems").asLong()).isEqualTo(2);
        // Tickets of another entity are not found through a service either
        var strangerId = UUID.randomUUID();
        var stranger = KEYCLOAK.token(strangerId, "Demandeur B", "requester");
        get("/api/me", stranger).expectStatus().isOk();
        jdbc.sql("UPDATE app_user SET entity_id = (SELECT id FROM entity WHERE id <> ? LIMIT 1) WHERE id = ?")
                .params(entity, strangerId).update();
        assertThat(json(get("/api/tickets?serviceId=" + id, stranger)).get("totalItems").asLong()).isZero();
        expectProblem(get("/api/tickets?serviceId=printing", requester), BAD_REQUEST);

        assertThat(export("serviceId=" + id)).singleElement().asString()
                .startsWith("\"" + with + "\";").endsWith(";\"Prêt\";\"إعارة\";\"'=Loan\";;");
        assertThat(export("entityId=" + entity)).hasSize(2)
                .anySatisfy(row -> assertThat(row).startsWith("\"" + without.get("number") + "\";").endsWith(";;;;;"));
    }

    @Test
    void agentAsksForPointsThatTheRequesterReadsInTheirLanguage() {
        attach();
        var id = json(post("/api/services", admin(), SERVICE)).get("id").asString();
        var path = "/api/tickets/" + json(open("\"" + id + "\"")).get("number").asLong();
        assertThat(json(get(path, requester)).get("servicePoints")).isEmpty();
        var agent = agent();
        assertThat(json(get(path, agent)).get("servicePoints").valueStream().map(point -> point.get("textAr").asString()))
                .containsExactly("التاريخ", "المدة");

        var asked = json(ask(path, agent, "WAITING", "La durée"));
        // The service may change afterwards, and the question stays what it was
        put("/api/services/" + id, admin(), withVersion(SERVICE.replace("La durée", "Jusqu’à quand"), 1)).expectStatus().isOk();

        assertThat(asked.get("status").asString()).isEqualTo("WAITING");
        var message = json(get(path, requester)).get("messages").get(0);
        assertThat(message.get("body").asString()).isEmpty();
        assertThat(message.get("points").toString())
                .isEqualTo("[{\"textFr\":\"La durée\",\"textAr\":\"المدة\",\"textEn\":\"How long\"}]");
        assertThat(json(get("/api/notifications", requester))).hasSize(1);
        expectProblem(ask(path, agent, "WAITING", "La durée"), CONFLICT);
        for (var status : List.of("RESOLVED", "")) {
            expectProblem(ask(path, agent, status, "La date"), BAD_REQUEST);
        }
        expectProblem(ask(path, requester, "WAITING", "La date"), FORBIDDEN);
        expectProblem(ask(path, requester, "", "La date"), BAD_REQUEST);
        assertThat(json(get(path, agent)).get("messages")).hasSize(1);
        assertThat(json(get(path + "/article-draft", agent)).get("answers")).isEmpty();
    }

    private ResponseSpec ask(String path, String token, String status, String point) {
        return post(path + "/messages", token, "{\"body\": \"\", \"status\": %s, \"points\": [\"%s\"]}"
                .formatted(status.isEmpty() ? "null" : '"' + status + '"', point));
    }

    /** From before the rule: nothing to ask for, rather than a wrong translation. */
    @Test
    void servicesWithUnevenLinesHaveNoPoints() {
        attach();
        var id = json(post("/api/services", admin(), SERVICE)).get("id").asString();
        jdbc.sql("UPDATE service SET hint_ar = 'التاريخ' WHERE id = ?").param(UUID.fromString(id)).update();

        var number = json(open("\"" + id + "\"")).get("number").asLong();
        assertThat(json(get("/api/tickets/" + number, agent())).get("servicePoints")).isEmpty();
        // Those that come with the app are even
        assertThat(jdbc.sql("""
                        SELECT count(*) FROM service WHERE position < 1000 AND
                            (regexp_count(hint_fr, '\n') <> regexp_count(hint_ar, '\n')
                             OR regexp_count(hint_fr, '\n') <> regexp_count(hint_en, '\n'))""")
                .query(Integer.class).single()).isZero();
    }

    @ParameterizedTest
    @CsvSource(quoteCharacter = '`', value = {
            "\"Prêt\",       \" \"",
            "\"Prêt\",       null",
            "\"A loan\",     \"a\\u0000b\"",
            "\"The date\\nHow long\", \"\"",
            "\"The date\\nHow long\", \"The date\"",
            "\"HARDWARE\",   \"PRINTER\"",
            "\"LOW\",        null",
            "\"OTHER\",      \"LOGO\"",
            "1000,           1001",
            "1000,           -1",
            "1000,           null",
            "true,           null",
    })
    void invalidServiceIsRejected(String valid, String invalid) {
        expectInvalid(SERVICE.replace(valid, invalid));
    }

    @Test
    void tooLongServiceIsRejected() {
        expectInvalid(SERVICE.replace("\"إعارة\"", "\"%s\"".formatted("x".repeat(101))));
        expectInvalid(SERVICE.replace("A loan", "x".repeat(301)));
        expectInvalid(SERVICE.replace("The date", "x".repeat(1001)));
    }

    private void expectInvalid(String body) {
        assertThat(body).isNotEqualTo(SERVICE);
        expectProblem(post("/api/services", admin(), body), BAD_REQUEST);
        expectProblem(put("/api/services/" + UUID.randomUUID(), admin(), body), BAD_REQUEST);
    }

    /** Attaches the requester to a new entity. */
    private UUID attach() {
        get("/api/me", requester).expectStatus().isOk();
        var entity = jdbc.sql("INSERT INTO entity (name_fr, name_ar, name_en) VALUES ('Test', 'Test', 'Test') RETURNING id")
                .query(UUID.class).single();
        jdbc.sql("UPDATE app_user SET entity_id = ? WHERE id = ?").params(entity, requesterId).update();
        return entity;
    }

    private ResponseSpec open(String serviceId) {
        return post("/api/tickets", requester, """
                {"serviceId": %s, "category": "OTHER", "priority": "HIGH", "subject": "Test", "description": "Test"}"""
                .formatted(serviceId));
    }

    private Stream<String> export(String filter) {
        return get("/api/tickets/export?" + filter, agent()).expectStatus().isOk()
                .expectBody(String.class).returnResult().getResponseBody().lines().skip(1);
    }

    private JsonNode list(String query, String token) {
        return json(get("/api/services" + query, token));
    }

    private static Stream<String> names(JsonNode services) {
        return services.valueStream().map(service -> service.get("nameFr").asString());
    }

    private static Stream<String> ids(JsonNode services) {
        return services.valueStream().map(service -> service.get("id").asString());
    }

    private static JsonNode json(ResponseSpec response) {
        return response.expectStatus().is2xxSuccessful().expectBody(JsonNode.class).returnResult().getResponseBody();
    }
}
