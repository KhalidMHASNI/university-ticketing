package io.github.khalidmhasni.ticketing;

import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import tools.jackson.databind.JsonNode;

import io.github.khalidmhasni.ticketing.notification.NotificationJob;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.FORBIDDEN;

/** Agents also hear about the tickets of other tests, so only the notifications of this test's ticket are read. */
class NotificationTest extends ApiTest {

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private NotificationJob job;

    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Demandeur A", "requester");
    private final UUID agentId = UUID.randomUUID();
    private final String agent = KEYCLOAK.token(agentId, "Agent A", "agent");
    private final UUID adminId = UUID.randomUUID();
    private final String admin = KEYCLOAK.token(adminId, "Administrateur A", "admin");
    private UUID entity;
    private long number;

    @BeforeEach
    void openTicket() {
        entity = newEntity();
        for (var token : List.of(requester, agent, admin)) {
            get("/api/me", token).expectStatus().isOk();
        }
        attach(requesterId, entity);
        number = json(post("/api/tickets", requester, """
                {"category": "NETWORK", "priority": "HIGH", "subject": "Wifi", "description": "Lent"}"""))
                .get("number").asLong();
    }

    @Test
    void eachEventReachesThoseConcernedExceptTheActor() {
        assertThat(types(requester)).isEmpty();
        assertThat(types(agent)).containsExactly("NEW_TICKET");
        assertThat(types(admin)).containsExactly("NEW_TICKET");
        clear();

        assign(agent, agentId);
        assertThat(types(agent)).isEmpty();
        assign(admin, null);
        assign(admin, agentId);
        assign(admin, agentId);
        assertThat(types(agent)).containsExactly("ASSIGNED");
        note(admin, "Encore eux");
        assertThat(types(agent)).containsExactly("INTERNAL_NOTE", "ASSIGNED");
        assertThat(types(requester)).isEmpty();
        clear();

        // The ticket is theirs, so the answer starts it: still one event
        reply(agent, "Quel étage ?");
        move(agent, "WAITING");
        assertThat(types(requester)).containsExactly("STATUS", "REPLY");
        assertThat(types(agent)).isEmpty();

        // This reply also moves the ticket: still one event
        reply(requester, "Le 2e");
        assertThat(types(agent)).containsExactly("REPLY");
        move(admin, "RESOLVED");
        assertThat(types(agent)).containsExactly("STATUS", "REPLY");
        assertThat(types(requester)).hasSize(3);
        assertThat(types(admin)).isEmpty();
    }

    @Test
    void whatARequesterDoesOnAnUnassignedTicketReachesTheWholeUnit() {
        clear();
        reply(requester, "L'examen est demain");
        assertThat(types(agent)).containsExactly("REPLY");
        assertThat(types(admin)).containsExactly("REPLY");
        assertThat(types(requester)).isEmpty();

        clear();
        reply(agent, "J'arrive");
        assertThat(types(requester)).containsExactly("REPLY");
        assertThat(types(admin)).isEmpty();

        assign(agent, null);
        move(agent, "RESOLVED");
        clear();
        move(requester, "IN_PROGRESS");
        assertThat(types(agent)).containsExactly("STATUS");
        assertThat(types(admin)).containsExactly("STATUS");
    }

    @Test
    void replyThatAlsoMovesTheTicketIsOneNotification() {
        for (var status : List.of("WAITING", "RESOLVED")) {
            clear();
            json(post("/api/tickets/%d/messages".formatted(number), agent,
                    "{\"body\": \"Voilà\", \"status\": \"%s\"}".formatted(status)));
            assertThat(types(requester)).containsExactly("REPLY");
            assertThat(types(agent)).isEmpty();
            assertThat(types(admin)).isEmpty();
        }
    }

    @Test
    void nobodyIsToldTwice() {
        // The requester has become an agent and takes their own ticket
        var promoted = KEYCLOAK.token(requesterId, "Demandeur A", "agent");
        assign(promoted, requesterId);

        reply(admin, "Bonjour");

        assertThat(types(promoted)).containsExactly("REPLY");
    }

    @Test
    void notificationShowsTheCurrentSubjectAndTheActor() {
        reply(agent, "Bonjour");
        jdbc.sql("UPDATE ticket SET subject = 'Wifi lent' WHERE number = ?").param(number).update();

        var notification = json(get("/api/notifications", requester)).get(0);

        assertThat(notification.propertyNames())
                .containsExactlyInAnyOrder("id", "type", "ticketNumber", "subject", "actor", "at", "read");
        assertThat(notification.get("subject").asString()).isEqualTo("Wifi lent");
        assertThat(notification.get("actor").get("id").asString()).isEqualTo(agentId.toString());
        assertThat(notification.get("actor").get("name").asString()).isEqualTo("Agent A");
        assertThat(notification.get("read").asBoolean()).isFalse();
        assertThat(jdbc.sql("SELECT id FROM notification WHERE recipient_id = ?").param(requesterId)
                .query(Long.class).single()).isNotEqualTo(notification.get("id").asLong());
    }

    @Test
    void listHasTheLatestFifty() {
        jdbc.sql("""
                INSERT INTO notification (recipient_id, ticket_number, type)
                SELECT :id, :number, 'STATUS' FROM generate_series(1, 50)""")
                .param("id", requesterId).param("number", number).update();
        reply(agent, "Bonjour");

        assertThat(types(requester)).hasSize(50).startsWith("REPLY", "STATUS");
        assertThat(unread(requester)).isEqualTo(51);
    }

    @Test
    void whoeverChangesEntityStillHearsAboutTheTicketsTheyOpened() {
        for (var elsewhere : new UUID[] {newEntity(), null}) {
            attach(requesterId, elsewhere);
            reply(agent, "Quel étage ?");
        }

        assertThat(types(requester)).containsExactly("REPLY", "REPLY");
        assertThat(unread(requester)).isEqualTo(2);
        read(requester, "null").expectStatus().isNoContent();
        assertThat(unread(requester)).isZero();
    }

    /** By an administrator, by a token without a role, or by one with another role. */
    @ParameterizedTest
    @ValueSource(strings = {"closed", "no role", "requester"})
    void overdueTicketOfAnAgentWhoLeavesIsAnnouncedToTheWholeUnit(String way) {
        assign(admin, agentId);
        due("now() - interval '1 hour'");
        job.run();
        clear();
        job.run();
        assertThat(types(admin)).isEmpty();

        switch (way) {
            case "closed" -> json(put("/api/users/%s/active".formatted(agentId), admin, "{\"active\": false}"));
            case "no role" -> expectProblem(get("/api/me", KEYCLOAK.token(agentId, "Agent A")), FORBIDDEN);
            default -> json(get("/api/me", KEYCLOAK.token(agentId, "Agent A", "requester")));
        }
        job.run();
        job.run();
        assertThat(types(admin)).containsExactly("OVERDUE");
        assertThat(jdbc.sql("SELECT count(*) FROM notification WHERE ticket_number = ? AND recipient_id = ?")
                .params(number, agentId).query(Long.class).single()).isZero();

        clear();
        reply(requester, "Toujours en panne");
        assertThat(types(admin)).containsExactly("REPLY");
    }

    @Test
    void formerAgentNoLongerHearsAboutInternalNotes() {
        assign(admin, agentId);
        clear();
        note(admin, "Avant");
        reply(admin, "Bonjour");
        assertThat(unread(agent)).isEqualTo(2);

        var demoted = KEYCLOAK.token(agentId, "Agent A", "requester");
        assertThat(json(get("/api/notifications", demoted))).isEmpty();
        assertThat(unread(demoted)).isZero();

        attach(agentId, entity);
        note(admin, "Après");
        assertThat(types(demoted)).containsExactly("REPLY");
        assertThat(unread(demoted)).isEqualTo(1);

        assertThat(types(agent)).containsExactly("REPLY", "INTERNAL_NOTE");
    }

    @Test
    void everyoneMarksTheirOwnAsRead() {
        reply(agent, "Un");
        reply(agent, "Deux");
        var ids = json(get("/api/notifications", requester)).valueStream().map(n -> n.get("id").asLong()).toList();

        read(agent, ids.toString()).expectStatus().isNoContent();
        read(requester, "[]").expectStatus().isNoContent();
        assertThat(unread(requester)).isEqualTo(2);

        read(requester, "[%d]".formatted(ids.getLast())).expectStatus().isNoContent();
        assertThat(json(get("/api/notifications", requester)).valueStream().map(n -> n.get("read").asBoolean()))
                .containsExactly(false, true);

        read(requester, "null").expectStatus().isNoContent();
        assertThat(unread(requester)).isZero();
    }

    @Test
    void invalidReadRequestIsRejected() {
        reply(agent, "Bonjour");
        for (var body : List.of("{}", "{\"ids\": [null]}", "{\"ids\": [\"a\"]}",
                "{\"ids\": %s}".formatted(Collections.nCopies(51, 1)))) {
            expectProblem(post("/api/notifications/read", requester, body), BAD_REQUEST);
        }
        assertThat(unread(requester)).isEqualTo(1);
    }

    @Test
    void overdueIsAnnouncedOncePerDueDate() {
        assign(admin, agentId);
        clear();
        due("now() + interval '1 hour'");
        job.run();
        for (var status : List.of("WAITING", "RESOLVED", "CLOSED")) {
            jdbc.sql("UPDATE ticket SET status = ?, due_at = now() - interval '1 day' WHERE number = ?")
                    .params(status, number).update();
            job.run();
        }
        assertThat(types(agent)).isEmpty();

        jdbc.sql("UPDATE ticket SET status = 'IN_PROGRESS' WHERE number = ?").param(number).update();
        var before = json(get("/api/tickets/" + number, requester));
        job.run();
        job.run();
        assertThat(types(agent)).containsExactly("OVERDUE");
        assertThat(json(get("/api/notifications", agent)).get(0).get("actor").isNull()).isTrue();
        assertThat(types(admin)).isEmpty();
        assertThat(types(requester)).isEmpty();
        assertThat(json(get("/api/tickets/" + number, requester))).isEqualTo(before);

        due("now() - interval '1 minute'");
        job.run();
        assertThat(types(agent)).containsExactly("OVERDUE", "OVERDUE");
    }

    @Test
    void overdueWithoutAnAgentIsAnnouncedToAllOfThem() {
        clear();
        due("now() - interval '1 day'");
        job.run();
        assertThat(types(agent)).containsExactly("OVERDUE");
        assertThat(types(admin)).containsExactly("OVERDUE");
        assertThat(types(requester)).isEmpty();

        // The assignee has lost their role, so nobody is in charge
        assign(admin, agentId);
        get("/api/me", KEYCLOAK.token(agentId, "Agent A", "requester")).expectStatus().isOk();
        attach(agentId, entity);
        clear();
        due("now() - interval '1 hour'");
        job.run();
        assertThat(types(admin)).containsExactly("OVERDUE");
        assertThat(types(KEYCLOAK.token(agentId, "Agent A", "requester"))).isEmpty();
    }

    @RepeatedTest(10)
    void simultaneousJobsAnnounceOnce() throws Exception {
        clear();
        due("now() - interval '1 day'");
        // With a single ticket the first run is over before the others start
        jdbc.sql("""
                INSERT INTO ticket (entity_id, requester_id, assignee_id, category, priority, subject, description, due_at)
                SELECT entity_id, requester_id, :agent, category, priority, subject, description, due_at
                FROM ticket, generate_series(1, 500) WHERE number = :number""")
                .param("agent", agentId).param("number", number).update();

        var start = new CyclicBarrier(8);
        try (var executor = Executors.newFixedThreadPool(8)) {
            for (var run : executor.invokeAll(Collections.nCopies(8, () -> {
                start.await();
                job.run();
                return null;
            }))) {
                run.get();
            }
        }

        var perTicketAndRecipient = jdbc.sql("""
                SELECT count(*) FROM notification n JOIN ticket t ON t.number = n.ticket_number
                WHERE t.entity_id = ? GROUP BY n.ticket_number, n.recipient_id""")
                .param(entity).query(Integer.class).list();
        // One for each assigned ticket, and the one without an agent for at least the agent and the administrator
        assertThat(perTicketAndRecipient).hasSizeGreaterThanOrEqualTo(502).containsOnly(1);
    }

    @Test
    void oldNotificationsAreDeleted() {
        clear();
        // More than one batch
        jdbc.sql("""
                INSERT INTO notification (recipient_id, ticket_number, type, read, at)
                SELECT :id, :number, 'STATUS', read, now() - age * interval '1 day'
                FROM (VALUES (true, 89), (true, 91), (false, 91), (false, 179), (false, 181)) AS n (read, age),
                     generate_series(1, 600)""")
                .param("id", requesterId).param("number", number).update();

        job.run();

        assertThat(jdbc.sql("""
                SELECT DISTINCT read || ' ' || extract(day FROM now() - at) || ' ' || count(*) OVER (PARTITION BY read, at)
                FROM notification WHERE ticket_number = ?""").param(number).query(String.class).list())
                .containsExactlyInAnyOrder("true 89 600", "false 91 600", "false 179 600");
    }

    private void due(String time) {
        jdbc.sql("UPDATE ticket SET due_at = " + time + " WHERE number = ?").param(number).update();
    }

    private void clear() {
        jdbc.sql("DELETE FROM notification WHERE ticket_number = ?").param(number).update();
    }

    private UUID newEntity() {
        return jdbc.sql("INSERT INTO entity (name_fr, name_ar, name_en) VALUES ('Test', 'Test', 'Test') RETURNING id")
                .query(UUID.class).single();
    }

    private void attach(UUID user, UUID entity) {
        jdbc.sql("UPDATE app_user SET entity_id = :entity WHERE id = :user")
                .param("entity", entity).param("user", user).update();
    }

    private void reply(String token, String text) {
        json(post("/api/tickets/%d/messages".formatted(number), token, "{\"body\": \"%s\"}".formatted(text)));
    }

    private void note(String token, String text) {
        json(post("/api/tickets/%d/messages".formatted(number), token,
                "{\"body\": \"%s\", \"internal\": true}".formatted(text)));
    }

    private void move(String token, String status) {
        json(put("/api/tickets/%d/status".formatted(number), token, "{\"status\": \"%s\"}".formatted(status)));
    }

    private void assign(String token, UUID assignee) {
        var id = assignee == null ? "null" : "\"%s\"".formatted(assignee);
        json(put("/api/tickets/%d/assignee".formatted(number), token, "{\"assigneeId\": %s}".formatted(id)));
    }

    private ResponseSpec read(String token, String ids) {
        return post("/api/notifications/read", token, "{\"ids\": %s}".formatted(ids));
    }

    private int unread(String token) {
        return json(get("/api/notifications/unread-count", token)).get("count").asInt();
    }

    /** Newest first. */
    private List<String> types(String token) {
        return json(get("/api/notifications", token)).valueStream()
                .filter(notification -> notification.get("ticketNumber").asLong() == number)
                .map(notification -> notification.get("type").asString()).toList();
    }

    private static JsonNode json(ResponseSpec response) {
        return response.expectStatus().is2xxSuccessful().expectBody(JsonNode.class).returnResult().getResponseBody();
    }
}
