package io.github.khalidmhasni.ticketing;

import java.util.List;
import java.util.UUID;
import java.util.stream.LongStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.BAD_REQUEST;

class WorkloadTest extends ApiTest {

    @Autowired
    private JdbcClient jdbc;

    private final String admin = admin();
    private final UUID karimId = UUID.randomUUID();
    private final String karim = KEYCLOAK.token(karimId, "Agent K", "agent");
    private final UUID saraId = UUID.randomUUID();
    private final String sara = KEYCLOAK.token(saraId, "Agent S", "agent");
    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Demandeur A", "requester");

    @BeforeEach
    void signIn() {
        for (var token : List.of(karim, sara, requester)) {
            get("/api/me", token).expectStatus().isOk();
        }
        var name = UUID.randomUUID().toString();
        var entity = json(post("/api/entities", admin,
                "{\"nameFr\": \"%s\", \"nameAr\": \"%s\", \"nameEn\": \"%s\"}".formatted(name, name, name)));
        put("/api/users/" + requesterId + "/entity", admin, "{\"entityId\": " + entity.get("id") + "}").expectStatus().isOk();
    }

    @Test
    void everyAgentIsCountedAndSoIsNobody() {
        var nobody = load(null);
        ticket(null, "NEW");
        var late = ticket(karimId, "IN_PROGRESS");
        jdbc.sql("UPDATE ticket SET due_at = now() - interval '1 day' WHERE number = ?").param(late).update();
        ticket(karimId, "IN_PROGRESS");
        ticket(karimId, "IN_PROGRESS", "WAITING");
        ticket(karimId, "IN_PROGRESS", "RESOLVED");

        assertThat(counts(load(karimId))).isEqualTo("true 2 1 1");
        assertThat(counts(load(saraId))).isEqualTo("true 0 0 0");
        assertThat(load(requesterId)).isNull();
        assertThat(load(null).get("open").asInt()).isEqualTo((nobody == null ? 0 : nobody.get("open").asInt()) + 1);
        assertThat(json(get("/api/workload/tickets?assignee=" + karimId, admin)).valueStream()
                .map(ticket -> ticket.get("number").asLong())).hasSize(3).startsWith(late);
    }

    @Test
    void somebodyWhoIsNoLongerAnAgentStaysListedUntilTheirTicketsAreHandedOver() {
        var number = ticket(karimId, "IN_PROGRESS");
        get("/api/me", KEYCLOAK.token(karimId, "Agent K", "requester")).expectStatus().isOk();
        assertThat(counts(load(karimId))).isEqualTo("false 1 0 0");
        expectProblem(move(saraId, karimId, number), BAD_REQUEST);

        assertThat(moved(karimId, saraId, number)).isEqualTo(1);
        assertThat(load(karimId)).isNull();
    }

    @Test
    void onlyWhatThePersonStillHasIsHandedOver() {
        var first = ticket(karimId, "IN_PROGRESS");
        var second = ticket(karimId, "IN_PROGRESS", "WAITING");
        var resolved = ticket(karimId, "IN_PROGRESS", "RESOLVED");
        var ofNobody = ticket(null, "NEW");

        assertThat(moved(karimId, saraId, first, second, resolved, ofNobody, 0)).isEqualTo(2);
        assertThat(assignee(first)).isEqualTo("Agent S");
        assertThat(assignee(second)).isEqualTo("Agent S");
        assertThat(assignee(resolved)).isEqualTo("Agent K");
        assertThat(assignee(ofNobody)).isNull();
        assertThat(moved(karimId, saraId, first)).isZero();

        var last = json(get("/api/tickets/" + first, sara)).get("history").valueStream().toList().getLast();
        assertThat(List.of(last.get("type").asString(), last.get("from").asString(), last.get("to").asString(),
                last.get("actor").get("name").asString())).containsExactly("ASSIGNEE", "Agent K", "Agent S", "Test Admin");
        assertThat(told(sara)).containsExactlyInAnyOrder(first, second);

        assertThat(moved(saraId, null, first)).isEqualTo(1);
        assertThat(moved(null, karimId, first, ofNobody)).isEqualTo(2);
        assertThat(assignee(ofNobody)).isEqualTo("Agent K");
    }

    @Test
    void anUnclearMoveIsRejected() {
        var number = ticket(karimId, "IN_PROGRESS");
        expectProblem(move(karimId, karimId, number), BAD_REQUEST);
        expectProblem(move(karimId, requesterId, number), BAD_REQUEST);
        expectProblem(move(karimId, saraId), BAD_REQUEST);
        expectProblem(move(karimId, saraId, LongStream.rangeClosed(1, 101).toArray()), BAD_REQUEST);
        expectProblem(post("/api/workload/moves", admin, "{\"from\": \"%s\", \"numbers\": [%d]}".formatted(karimId, number)),
                BAD_REQUEST);
        assertThat(assignee(number)).isEqualTo("Agent K");
    }

    @Test
    void whatIsResolvedWithItsMainTicketIsNoWorkOfNobody() {
        var main = ticket(karimId, "IN_PROGRESS");
        var before = load(null) == null ? 0 : load(null).get("open").asInt();
        var linked = ticket(null, "NEW");
        post("/api/tickets/" + main + "/linked", karim, "{\"numbers\": [" + linked + "]}").expectStatus().isOk();
        assertThat(load(null) == null ? 0 : load(null).get("open").asInt()).isEqualTo(before);

        // Reopened alone, it is work again
        put("/api/tickets/" + main + "/status", karim, "{\"status\": \"RESOLVED\"}").expectStatus().isOk();
        put("/api/tickets/" + linked + "/status", karim, "{\"status\": \"IN_PROGRESS\"}").expectStatus().isOk();
        jdbc.sql("UPDATE ticket SET assignee_id = NULL WHERE number = ?").param(linked).update();
        assertThat(load(null).get("open").asInt()).isEqualTo(before + 1);
    }

    private long ticket(UUID assignee, String... statuses) {
        var number = json(post("/api/tickets", requester, """
                {"category": "HARDWARE", "priority": "LOW", "subject": "a", "description": "b"}""")).get("number").asLong();
        if (assignee != null) {
            put("/api/tickets/" + number + "/assignee", karim, "{\"assigneeId\": \"" + assignee + "\"}").expectStatus().isOk();
        }
        for (var status : statuses) {
            if (!status.equals("NEW")) {
                put("/api/tickets/" + number + "/status", karim, "{\"status\": \"" + status + "\"}").expectStatus().isOk();
            }
        }
        return number;
    }

    private int moved(UUID from, UUID to, long... numbers) {
        return json(move(from, to, numbers)).get("count").asInt();
    }

    private ResponseSpec move(UUID from, UUID to, long... numbers) {
        return post("/api/workload/moves", admin, "{\"from\": %s, \"to\": %s, \"numbers\": %s}".formatted(
                quoted(from), quoted(to), LongStream.of(numbers).boxed().toList()));
    }

    private static String quoted(UUID id) {
        return id == null ? "null" : "\"" + id + "\"";
    }

    /** That of the person, or of nobody for null; null when there is none. */
    private JsonNode load(UUID person) {
        return json(get("/api/workload", admin)).valueStream()
                .filter(load -> person == null ? load.get("person").isNull()
                        : !load.get("person").isNull() && load.get("person").get("id").asString().equals(person.toString()))
                .findFirst().orElse(null);
    }

    private static String counts(JsonNode load) {
        return String.join(" ", List.of("agent", "open", "waiting", "late").stream()
                .map(field -> load.get(field).asString()).toList());
    }

    private String assignee(long number) {
        var assignee = json(get("/api/tickets/" + number, karim)).get("assignee");
        return assignee.isNull() ? null : assignee.get("name").asString();
    }

    private List<Long> told(String token) {
        return json(get("/api/notifications", token)).valueStream()
                .filter(notification -> notification.get("type").asString().equals("ASSIGNED"))
                .map(notification -> notification.get("ticketNumber").asLong()).toList();
    }

    private static JsonNode json(ResponseSpec response) {
        return response.expectStatus().is2xxSuccessful().expectBody(JsonNode.class).returnResult().getResponseBody();
    }
}
