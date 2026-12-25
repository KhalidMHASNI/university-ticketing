package io.github.khalidmhasni.ticketing;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/** An agent opens a ticket for somebody on the phone. */
class RequesterTest extends ApiTest {

    private static final String TICKET = """
            {"category": "NETWORK", "priority": "HIGH", "subject": "Wifi", "description": "Lent"}""";

    @Autowired
    private JdbcClient jdbc;

    /** In every name here, so that the people of other tests are not found. */
    private final String mark = "m" + UUID.randomUUID().toString().substring(0, 8);
    private final UUID callerId = UUID.randomUUID();
    private final String caller = KEYCLOAK.token(callerId, "Élodie Demandeur " + mark, "requester");
    private final UUID agentId = UUID.randomUUID();
    private final String agent = KEYCLOAK.token(agentId, "Agent " + mark, "agent");
    private UUID entity;

    @BeforeEach
    void signIn() {
        entity = jdbc.sql("INSERT INTO entity (name_fr, name_ar, name_en) VALUES ('Établissement', 'E', 'E') RETURNING id")
                .query(UUID.class).single();
        signIn(callerId, caller, entity);
        signIn(agentId, agent, entity);
    }

    @Test
    void ticketIsTheCallersAndSaysWhoTypedIt() {
        var colleague = KEYCLOAK.token(UUID.randomUUID(), "Collègue", "agent");
        get("/api/me", colleague).expectStatus().isOk();

        var ticket = json(open(callerId, agent));

        assertThat(ticket.get("requester").get("id").asString()).isEqualTo(callerId.toString());
        assertThat(ticket.get("entity").get("id").asString()).isEqualTo(entity.toString());
        assertThat(ticket.get("status").asString()).isEqualTo("NEW");
        var path = "/api/tickets/" + ticket.get("number").asLong();
        var theirs = json(get(path, caller));
        assertThat(theirs.get("history")).hasSize(1);
        assertThat(theirs.get("history").get(0).get("actor").get("id").asString()).isEqualTo(agentId.toString());
        assertThat(types(caller)).containsExactly("OPENED_FOR_YOU");
        assertThat(types(colleague)).contains("NEW_TICKET").doesNotContain("OPENED_FOR_YOU");
        assertThat(types(agent)).isEmpty();

        // From here on like any other of theirs
        post(path + "/messages", agent, "{\"body\": \"Réparé\", \"status\": \"RESOLVED\"}").expectStatus().isOk();
        put(path + "/rating", caller, "{\"score\": 5}").expectStatus().isOk();
        expectProblem(put(path + "/rating", agent, "{\"score\": 5}"), FORBIDDEN);
    }

    @Test
    void ticketForACallerThatIsSentAgainIsOneTicketAndOneNotification() {
        var request = "{\"requestId\": \"%s\", ".formatted(UUID.randomUUID()) + TICKET.strip().substring(1);
        var path = "/api/requesters/%s/tickets".formatted(callerId);

        var first = json(post(path, agent, request));

        assertThat(json(post(path, agent, request)).get("number")).isEqualTo(first.get("number"));
        assertThat(types(caller)).containsExactly("OPENED_FOR_YOU");
    }

    @Test
    void peopleAreFoundByTheWordsOfTheirNameWithoutTheirEmail() {
        jdbc.sql("UPDATE app_user SET email = 'secret@example.test' WHERE id = ?").param(callerId).update();

        for (var words : List.of(mark, "elodie " + mark, mark + "  DEMANDEUR  ")) {
            var found = json(get("/api/requesters?q=" + words, agent));
            assertThat(found).as(words).hasSize(1);
            assertThat(found.get(0).propertyNames()).containsExactlyInAnyOrder("id", "name", "entity");
            assertThat(found.get(0).get("id").asString()).isEqualTo(callerId.toString());
        }
        for (var words : List.of("secret@example", "elodie% " + mark, "_lodie " + mark, "karim " + mark, "agent " + mark)) {
            assertThat(json(get("/api/requesters?q=" + words, agent))).as(words).isEmpty();
        }
        assertThat(json(get("/api/requesters/" + callerId, agent)).toString()).doesNotContain("secret@example");
        for (var query : List.of("", "?q=", "?q= ", "?q=" + "x".repeat(101))) {
            expectProblem(get("/api/requesters" + query, agent), BAD_REQUEST);
        }
    }

    @Test
    void theirOpenTicketsComeAlongTheLatestFirst() {
        var first = number(open(callerId, agent));
        var resolved = number(open(callerId, agent));
        var last = number(post("/api/tickets", caller, TICKET));
        jdbc.sql("UPDATE ticket SET status = 'RESOLVED' WHERE number = ?").param(resolved).update();
        var other = UUID.randomUUID();
        signIn(other, KEYCLOAK.token(other, "Autre", "requester"), entity);
        open(other, agent).expectStatus().isCreated();

        assertThat(json(get("/api/requesters/" + callerId, agent)).get("openTickets").valueStream()
                .map(ticket -> ticket.get("number").asLong())).containsExactly(last, first);
    }

    @Test
    void onlyForARequesterWithAnEntity() {
        var without = UUID.randomUUID();
        get("/api/me", KEYCLOAK.token(without, "Sans " + mark, "requester")).expectStatus().isOk();

        for (var id : List.of(without, agentId, UUID.randomUUID())) {
            expectProblem(get("/api/requesters/" + id, agent), NOT_FOUND);
            expectProblem(open(id, agent), NOT_FOUND);
        }
        assertThat(json(get("/api/requesters?q=" + mark, agent))).hasSize(1);
        assertThat(jdbc.sql("SELECT count(*) FROM ticket WHERE requester_id IN (?, ?)").params(without, agentId)
                .query(Integer.class).single()).isZero();
        expectProblem(post("/api/requesters/%s/tickets".formatted(callerId), agent, "{}"), BAD_REQUEST);
    }

    /** The same answer for a colleague, for themselves and for nobody, or it would tell who exists. */
    @Test
    void requestersCannotUseItNorLearnAnythingFromIt() {
        for (var id : List.of(callerId, agentId, UUID.randomUUID())) {
            expectProblem(get("/api/requesters/" + id, caller), FORBIDDEN);
            expectProblem(open(id, caller), FORBIDDEN);
        }
        expectProblem(get("/api/requesters?q=" + mark, caller), FORBIDDEN);
        // What they add to their own ticket is ignored like any unknown field
        var ticket = json(post("/api/tickets", caller,
                TICKET.replace("}", ", \"requesterId\": \"%s\"}".formatted(agentId))));
        assertThat(ticket.get("requester").get("id").asString()).isEqualTo(callerId.toString());
        expectProblem(post("/api/tickets", agent, TICKET), FORBIDDEN);
    }

    private void signIn(UUID id, String token, UUID entity) {
        get("/api/me", token).expectStatus().isOk();
        jdbc.sql("UPDATE app_user SET entity_id = ? WHERE id = ?").params(entity, id).update();
    }

    private ResponseSpec open(UUID requesterId, String token) {
        return post("/api/requesters/%s/tickets".formatted(requesterId), token, TICKET);
    }

    private List<String> types(String token) {
        return json(get("/api/notifications", token)).valueStream().map(n -> n.get("type").asString()).toList();
    }

    private static long number(ResponseSpec response) {
        return json(response).get("number").asLong();
    }

    private static JsonNode json(ResponseSpec response) {
        return response.expectStatus().is2xxSuccessful().expectBody(JsonNode.class).returnResult().getResponseBody();
    }
}
