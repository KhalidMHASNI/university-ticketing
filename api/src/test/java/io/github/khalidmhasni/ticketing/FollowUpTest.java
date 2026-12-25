package io.github.khalidmhasni.ticketing;

import java.time.LocalDate;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import tools.jackson.databind.JsonNode;

import io.github.khalidmhasni.ticketing.followup.FollowUpJob;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;

/** Reminders and automatic closing. Days are counted back from today, by the calendar as it is. */
class FollowUpTest extends ApiTest {

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private FollowUpJob job;

    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Demandeur A", "requester");
    private final String agent = agent();
    private long number;

    @BeforeEach
    void openTicket() {
        get("/api/me", requester).expectStatus().isOk();
        jdbc.sql("""
                WITH entity AS (INSERT INTO entity (name_fr, name_ar, name_en) VALUES ('Test', 'Test', 'Test') RETURNING id)
                UPDATE app_user SET entity_id = entity.id FROM entity WHERE app_user.id = ?""").param(requesterId).update();
        number = json(post("/api/tickets", requester, """
                {"category": "OTHER", "priority": "LOW", "subject": "Test", "description": "Test"}""")).get("number").asLong();
        move("IN_PROGRESS");
    }

    @AfterEach
    void switchOff() {
        set("null", "null").expectStatus().isOk();
    }

    @Test
    void nothingHappensUntilAnAdministratorWantsIt() {
        get("/api/settings/follow-up", agent).expectStatus().isOk().expectBody()
                .json("{\"remindAfterDays\": null, \"closeAfterDays\": null}");
        move("WAITING");
        begin("waiting_since", 100);
        job.run();
        move("IN_PROGRESS");
        move("RESOLVED");
        begin("resolved_at", 100);
        job.run();
        assertThat(ticket().get("status").asString()).isEqualTo("RESOLVED");
        assertThat(types()).containsOnly("STATUS");
    }

    @Test
    void requesterIsRemindedOnceForEachWait() {
        set("3", "null").expectStatus().isOk().expectBody().json("{\"remindAfterDays\": 3, \"closeAfterDays\": null}");
        move("WAITING");
        clear();
        begin("waiting_since", 2);
        job.run();
        assertThat(types()).isEmpty();

        begin("waiting_since", 3);
        // A day off does not count
        var dayOff = jdbc.sql("""
                INSERT INTO day_off (date, yearly, name_fr, name_ar, name_en)
                SELECT max(day), false, 'Test', 'Test', 'Test' FROM working_days(current_date - 10, current_date - 1) AS day
                RETURNING date""").query(LocalDate.class).single();
        try {
            job.run();
            assertThat(types()).isEmpty();
        } finally {
            jdbc.sql("DELETE FROM day_off WHERE date = ? AND NOT yearly").param(dayOff).update();
        }
        var version = ticket().get("version").asInt();
        job.run();
        job.run();
        assertThat(types()).containsExactly("REMINDER");
        assertThat(json(get("/api/notifications", requester)).get(0).get("actor").isNull()).isTrue();
        var history = ticket().get("history").valueStream().toList().getLast();
        assertThat(history.get("type").asString()).isEqualTo("REMINDED");
        assertThat(history.get("actor").isNull()).isTrue();
        assertThat(ticket().get("version").asInt()).isEqualTo(version);

        move("IN_PROGRESS");
        move("WAITING");
        clear();
        job.run();
        assertThat(types()).isEmpty();
        begin("waiting_since", 5);
        job.run();
        assertThat(types()).containsExactly("REMINDER");
    }

    @Test
    void resolvedTicketIsAnnouncedAndThenClosed() {
        set("null", "5").expectStatus().isOk();
        move("RESOLVED");
        clear();
        begin("resolved_at", 2);
        job.run();
        assertThat(ticket().get("closesOn").isNull()).isTrue();

        // Two working days of notice, also for a ticket resolved long before this was switched on
        begin("resolved_at", 100);
        job.run();
        job.run();
        assertThat(types()).containsExactly("CLOSING_SOON");
        var last = jdbc.sql("""
                SELECT day::text FROM working_days(current_date, current_date + 60) AS day
                WHERE day > (now() AT TIME ZONE 'Africa/Casablanca')::date ORDER BY day OFFSET 1 LIMIT 1""")
                .query(String.class).single();
        assertThat(ticket().get("closesOn").asString()).isEqualTo(last);
        assertThat(ticket().get("history").valueStream().toList().getLast().get("to").asString()).isEqualTo(last);
        assertThat(ticket().get("status").asString()).isEqualTo("RESOLVED");

        lastDay("0");
        job.run();
        assertThat(ticket().get("status").asString()).isEqualTo("RESOLVED");
        lastDay("1");
        job.run();
        var closed = ticket();
        assertThat(closed.get("status").asString()).isEqualTo("CLOSED");
        assertThat(closed.get("closesOn").isNull()).isTrue();
        assertThat(closed.get("resolvedAt").isNull()).isFalse();
        var history = closed.get("history").valueStream().toList().getLast();
        assertThat(history.get("from").asString() + history.get("to").asString()).isEqualTo("RESOLVEDCLOSED");
        assertThat(history.get("actor").isNull()).isTrue();
    }

    @Test
    void reopeningOrAMessageOfTheRequesterStopsTheClosing() {
        set("null", "3").expectStatus().isOk();
        move("RESOLVED");
        begin("resolved_at", 3);
        job.run();
        assertThat(ticket().get("closesOn").isNull()).isFalse();
        write(requester, "Toujours pas");
        assertThat(ticket().get("closesOn").isNull()).isTrue();
        job.run();
        assertThat(ticket().get("closesOn").isNull()).isTrue();
        // An answer starts it again
        write(agent, "Et maintenant ?");
        job.run();
        assertThat(ticket().get("closesOn").isNull()).isFalse();

        put(path() + "/status", requester, "{\"status\": \"IN_PROGRESS\"}").expectStatus().isOk();
        assertThat(ticket().get("closesOn").isNull()).isTrue();
        job.run();
        assertThat(ticket().get("status").asString()).isEqualTo("IN_PROGRESS");
    }

    @Test
    void switchedOffAndOnAgainItIsAnnouncedAgain() {
        set("null", "3").expectStatus().isOk();
        move("RESOLVED");
        begin("resolved_at", 3);
        job.run();
        lastDay("1");
        set("null", "null").expectStatus().isOk();
        set("null", "3").expectStatus().isOk();
        job.run();
        assertThat(ticket().get("status").asString()).isEqualTo("RESOLVED");
        assertThat(types()).startsWith("CLOSING_SOON", "CLOSING_SOON");
    }

    @RepeatedTest(5)
    void simultaneousJobsDoEverythingOnce() throws Exception {
        set("1", "3").expectStatus().isOk();
        clear();
        // With a single ticket the first run is over before the others start
        jdbc.sql("""
                INSERT INTO ticket (entity_id, requester_id, category, priority, subject, description, due_at, status,
                                    waiting_since, resolved_at, closes_on)
                SELECT entity_id, requester_id, category, priority, subject, description, due_at, kind.status,
                       now() - kind.waiting, now() - kind.resolved, current_date - kind.closes
                FROM ticket, generate_series(1, 200),
                     (VALUES ('WAITING', interval '90 days', NULL, NULL), ('RESOLVED', NULL, interval '90 days', NULL),
                             ('RESOLVED', NULL, interval '90 days', 5)) AS kind (status, waiting, resolved, closes)
                WHERE number = ?""").param(number).update();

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

        assertThat(jdbc.sql("""
                SELECT h.type || ' ' || count(*) || ' ' || count(DISTINCT h.ticket_number)
                FROM ticket_history h JOIN ticket t ON t.number = h.ticket_number
                WHERE t.requester_id = ? AND h.actor_id IS NULL GROUP BY h.type""").param(requesterId).query(String.class).list())
                .containsExactlyInAnyOrder("REMINDED 200 200", "CLOSING 200 200", "STATUS 200 200");
        assertThat(jdbc.sql("SELECT type || ' ' || count(*) FROM notification WHERE recipient_id = ? GROUP BY type")
                .param(requesterId).query(String.class).list())
                .containsExactlyInAnyOrder("REMINDER 200", "CLOSING_SOON 200");
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"remindAfterDays\": 3}", "{\"remindAfterDays\": 0, \"closeAfterDays\": null}",
            "{\"remindAfterDays\": 31, \"closeAfterDays\": null}", "{\"remindAfterDays\": null, \"closeAfterDays\": 2}",
            "{\"remindAfterDays\": null, \"closeAfterDays\": 61}"})
    void invalidSettingIsRejected(String body) {
        expectProblem(put("/api/settings/follow-up", admin(), body), BAD_REQUEST);
    }

    @Test
    void administratorsDoNotOverwriteEachOther() {
        var seen = json(get("/api/settings/follow-up", admin())).get("version").asInt();
        set("3", "10").expectStatus().isOk();
        expectProblem(put("/api/settings/follow-up", admin(),
                withVersion("{\"remindAfterDays\": null, \"closeAfterDays\": null}", seen)), CONFLICT);
        assertThat(json(get("/api/settings/follow-up", admin())).get("closeAfterDays").asInt()).isEqualTo(10);
    }

    /** Moves the beginning so far back that this many working days have begun since. */
    private void begin(String column, int workingDays) {
        jdbc.sql("""
                UPDATE ticket SET %s = (
                    SELECT day::timestamp AT TIME ZONE 'Africa/Casablanca' + interval '12 hours'
                    FROM (SELECT (now() AT TIME ZONE 'Africa/Casablanca')::date AS today) AS clock,
                         working_days(today - 300, today) AS day
                    ORDER BY day DESC OFFSET ? LIMIT 1)
                WHERE number = ?""".formatted(column)).params(workingDays, number).update();
    }

    private void lastDay(String daysAgo) {
        jdbc.sql("UPDATE ticket SET closes_on = (now() AT TIME ZONE 'Africa/Casablanca')::date - ?::int WHERE number = ?")
                .params(daysAgo, number).update();
    }

    private ResponseSpec set(String remind, String close) {
        var version = json(get("/api/settings/follow-up", admin())).get("version").asInt();
        return put("/api/settings/follow-up", admin(),
                withVersion("{\"remindAfterDays\": %s, \"closeAfterDays\": %s}".formatted(remind, close), version));
    }

    private void write(String token, String text) {
        post(path() + "/messages", token, "{\"body\": \"%s\"}".formatted(text)).expectStatus().isOk();
    }

    private void move(String status) {
        put(path() + "/status", agent, "{\"status\": \"%s\"}".formatted(status)).expectStatus().isOk();
    }

    private void clear() {
        jdbc.sql("DELETE FROM notification WHERE recipient_id = ?").param(requesterId).update();
    }

    private List<String> types() {
        return json(get("/api/notifications", requester)).valueStream().map(n -> n.get("type").asString()).toList();
    }

    private String path() {
        return "/api/tickets/" + number;
    }

    private JsonNode ticket() {
        return json(get(path(), requester));
    }

    private static JsonNode json(ResponseSpec response) {
        return response.expectStatus().is2xxSuccessful().expectBody(JsonNode.class).returnResult().getResponseBody();
    }
}
