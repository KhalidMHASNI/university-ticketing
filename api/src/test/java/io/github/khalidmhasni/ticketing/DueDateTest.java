package io.github.khalidmhasni.ticketing;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import tools.jackson.databind.JsonNode;

import static java.time.temporal.ChronoUnit.SECONDS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/** Time passes by moving the dates of a ticket into the past. All time is working time here: see CalendarTest. */
class DueDateTest extends ApiTest {

    private static final String DEFAULT_SLA = """
            {"URGENT": 4, "HIGH": 8, "NORMAL": 24, "LOW": 40}""";

    @Autowired
    private JdbcClient jdbc;

    private final String agent = agent();
    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Demandeur A", "requester");

    @BeforeEach
    void signIn() {
        get("/api/me", requester).expectStatus().isOk();
        jdbc.sql("UPDATE app_user SET entity_id = (SELECT id FROM entity LIMIT 1) WHERE id = ?")
                .param(requesterId).update();
        OWNER.sql("""
                CREATE TABLE saved_hours AS TABLE working_hours;
                CREATE TABLE saved_day_off AS TABLE day_off;
                DELETE FROM working_hours;
                DELETE FROM day_off;
                INSERT INTO working_hours (weekday, opens, closes) SELECT day, '00:00', '24:00' FROM generate_series(1, 7) AS day
                """).update();
    }

    @AfterEach
    void putBackTheCalendar() {
        OWNER.sql("""
                DELETE FROM working_hours;
                INSERT INTO working_hours TABLE saved_hours;
                INSERT INTO day_off TABLE saved_day_off;
                DROP TABLE saved_hours, saved_day_off
                """).update();
    }

    @Test
    void dueDateIsTheCreationPlusTheHoursOfThePriority() {
        Map.of("URGENT", 4, "HIGH", 8, "NORMAL", 24, "LOW", 40).forEach((priority, hours) -> {
            var ticket = create(priority);
            assertThat(time(ticket, "dueAt")).isEqualTo(time(ticket, "createdAt").plusHours(hours));
            assertThat(ticket.get("overdue").asBoolean()).isFalse();
            assertThat(ticket.get("resolvedAt").isNull()).isTrue();
        });
    }

    @Test
    void waitingStopsTheClock() {
        var ticket = create("URGENT");
        move(ticket, "IN_PROGRESS");
        letPass(ticket, 5);
        assertThat(reload(ticket).get("overdue").asBoolean()).isTrue();

        assertThat(move(ticket, "WAITING").get("overdue").asBoolean()).isFalse();
        letPass(ticket, 50);
        // The requester's reply ends the wait
        var resumed = json(post(path(ticket) + "/messages", requester, "{\"body\": \"Voici\"}"));

        assertThat(time(resumed, "dueAt")).isCloseTo(time(resumed, "createdAt").plusHours(4 + 50), within(9, SECONDS));
        assertThat(resumed.get("overdue").asBoolean()).isTrue();

        // A second wait is added to the first, and a new priority keeps both
        move(ticket, "WAITING");
        letPass(ticket, 10);
        var raised = json(classify(ticket, "HARDWARE", "HIGH"));
        assertThat(time(raised, "dueAt")).isCloseTo(time(raised, "createdAt").plusHours(8 + 50), within(9, SECONDS));
        var again = move(ticket, "IN_PROGRESS");
        assertThat(time(again, "dueAt")).isCloseTo(time(again, "createdAt").plusHours(8 + 60), within(9, SECONDS));
    }

    @Test
    void resolvedDateIsKeptOnClosingAndClearedOnReopening() {
        var ticket = create("HIGH");
        move(ticket, "IN_PROGRESS");
        letPass(ticket, 100);
        var resolved = move(ticket, "RESOLVED");
        assertThat(resolved.get("resolvedAt")).isEqualTo(resolved.get("updatedAt"));
        assertThat(resolved.get("overdue").asBoolean()).isFalse();

        var reopened = json(put(path(ticket) + "/status", requester, "{\"status\": \"IN_PROGRESS\"}"));
        assertThat(reopened.get("resolvedAt").isNull()).isTrue();
        assertThat(time(reopened, "dueAt")).isCloseTo(time(reopened, "updatedAt").plusHours(8), within(9, SECONDS));
        // A new priority counts from the reopening too: the ticket would otherwise be late at once
        assertThat(time(json(classify(ticket, "HARDWARE", "URGENT")), "dueAt"))
                .isCloseTo(time(reopened, "updatedAt").plusHours(4), within(9, SECONDS));

        move(ticket, "RESOLVED");
        letPass(ticket, 1);
        var before = reload(ticket);
        var closed = move(ticket, "CLOSED");
        assertThat(closed.get("resolvedAt")).isEqualTo(before.get("resolvedAt"));
        assertThat(closed.get("dueAt")).isEqualTo(before.get("dueAt"));
    }

    @Test
    void classificationRecordsOnlyWhatChanged() {
        var created = create("HIGH");
        assertThat(json(classify(created, "HARDWARE", "HIGH"))).isEqualTo(reload(created));
        assertThat(changes(reload(created))).isEmpty();

        var moved = json(classify(created, "NETWORK", "HIGH"));
        assertThat(moved.get("category").asString()).isEqualTo("NETWORK");
        assertThat(moved.get("dueAt")).isEqualTo(created.get("dueAt"));
        assertThat(time(moved, "updatedAt")).isAfter(time(created, "updatedAt"));
        assertThat(changes(moved)).containsExactly("CATEGORY HARDWARE NETWORK");

        var lowered = json(classify(created, "NETWORK", "LOW"));
        assertThat(time(lowered, "dueAt")).isEqualTo(time(created, "createdAt").plusHours(40));
        assertThat(changes(lowered)).containsExactly("CATEGORY HARDWARE NETWORK", "PRIORITY HIGH LOW");
    }

    @Test
    void classificationIsRefused() {
        var ticket = create("HIGH");
        for (var body : List.of("{\"category\": \"NETWORK\"}", "{\"priority\": \"LOW\"}",
                "{\"category\": \"NETWORK\", \"priority\": \"SOON\"}")) {
            expectProblem(put(path(ticket) + "/classification", agent, body), BAD_REQUEST);
        }
        expectProblem(put("/api/tickets/0/classification", agent,
                "{\"category\": \"NETWORK\", \"priority\": \"LOW\"}"), NOT_FOUND);
        for (var status : List.of("IN_PROGRESS", "RESOLVED", "CLOSED")) {
            move(ticket, status);
        }
        expectProblem(classify(ticket, "NETWORK", "LOW"), CONFLICT);
        assertThat(reload(ticket).get("category").asString()).isEqualTo("HARDWARE");
    }

    @Test
    void newHoursApplyToTicketsCreatedOrReclassifiedAfterwards() {
        get("/api/settings/sla", agent).expectStatus().isOk().expectBody().json(DEFAULT_SLA);
        var existing = create("URGENT");
        try {
            var changed = DEFAULT_SLA.replace(" 4,", " 2,").replace("24", "2000");
            put("/api/settings/sla", admin(), withVersion(changed, slaVersion())).expectStatus().isOk().expectBody().json(changed);
            get("/api/settings/sla", agent).expectStatus().isOk().expectBody().json(changed);

            assertThat(reload(existing).get("dueAt")).isEqualTo(existing.get("dueAt"));
            var created = create("NORMAL");
            assertThat(time(created, "dueAt")).isEqualTo(time(created, "createdAt").plusHours(2000));
            var urgent = json(classify(created, "HARDWARE", "URGENT"));
            assertThat(time(urgent, "dueAt")).isEqualTo(time(created, "createdAt").plusHours(2));

            for (var hours : List.of("0", "2001", "null", "\"soon\"")) {
                expectProblem(put("/api/settings/sla", admin(), withVersion(DEFAULT_SLA.replace("24", hours), slaVersion())), BAD_REQUEST);
            }
            get("/api/settings/sla", agent).expectBody().json(changed);
        } finally {
            put("/api/settings/sla", admin(), withVersion(DEFAULT_SLA, slaVersion())).expectStatus().isOk();
        }
    }

    private int slaVersion() {
        return json(get("/api/settings/sla", agent)).get("version").asInt();
    }

    /** One ticket waited 10 hours before it was reopened and 3 hours after; another one is waiting now. */
    @Test
    void existingTicketsGetTheirDatesFromTheHistory() {
        OWNER.sql("CREATE DATABASE before_due_dates").update();
        var database = new DriverManagerDataSource(
                POSTGRES.getJdbcUrl().replace("/" + POSTGRES.getDatabaseName(), "/before_due_dates"),
                POSTGRES.getUsername(), POSTGRES.getPassword());
        var old = JdbcClient.create(database);
        Flyway.configure().dataSource(database).target("3").load().migrate();
        old.sql("""
                INSERT INTO app_user (id, name, role) VALUES (gen_random_uuid(), 'Demandeur A', 'REQUESTER');
                INSERT INTO ticket (entity_id, requester_id, category, priority, status, subject, description,
                                    created_at, updated_at)
                SELECT (SELECT id FROM entity LIMIT 1), id, 'OTHER', 'HIGH', status, 'Test', 'Test',
                       '2026-01-01 00:00Z', '2026-01-09 00:00Z'
                FROM app_user, unnest(ARRAY['CLOSED', 'WAITING', 'NEW']) WITH ORDINALITY AS s (status, position)
                ORDER BY position;
                INSERT INTO ticket_history (ticket_number, actor_id, actor_name, type, old_value, new_value, at)
                SELECT ticket, id, name, type, old, new, at::timestamptz
                FROM app_user, (VALUES
                    (1, 1, 'CREATED', NULL, 'NEW', '2026-01-01 00:00Z'),
                    (2, 1, 'STATUS', 'NEW', 'IN_PROGRESS', '2026-01-01 01:00Z'),
                    (3, 1, 'STATUS', 'IN_PROGRESS', 'WAITING', '2026-01-01 02:00Z'),
                    (4, 1, 'STATUS', 'WAITING', 'IN_PROGRESS', '2026-01-01 12:00Z'),
                    (5, 1, 'STATUS', 'IN_PROGRESS', 'RESOLVED', '2026-01-02 00:00Z'),
                    (6, 1, 'STATUS', 'RESOLVED', 'IN_PROGRESS', '2026-01-03 00:00Z'),
                    (7, 1, 'STATUS', 'IN_PROGRESS', 'WAITING', '2026-01-03 01:00Z'),
                    (8, 1, 'ASSIGNEE', NULL, 'Agent A', '2026-01-03 02:00Z'),
                    (9, 1, 'STATUS', 'WAITING', 'IN_PROGRESS', '2026-01-03 04:00Z'),
                    (10, 1, 'STATUS', 'IN_PROGRESS', 'RESOLVED', '2026-01-03 05:00Z'),
                    (11, 1, 'STATUS', 'RESOLVED', 'CLOSED', '2026-01-04 00:00Z'),
                    (12, 2, 'STATUS', 'IN_PROGRESS', 'WAITING', '2026-01-02 00:00Z')
                ) AS h (position, ticket, type, old, new, at)
                ORDER BY position
                """).update();

        Flyway.configure().dataSource(database).target("4").load().migrate();

        assertThat(old.sql("""
                SELECT concat_ws(' ', number, to_char(due_at AT TIME ZONE 'UTC', 'DD/HH24'),
                                 to_char(resolved_at AT TIME ZONE 'UTC', '"resolved" DD/HH24'),
                                 to_char(waiting_since AT TIME ZONE 'UTC', '"waiting" DD/HH24'))
                FROM ticket ORDER BY number
                """).query(String.class).list())
                .containsExactly("1 04/03 resolved 03/05", "2 02/00 waiting 02/00", "3 02/00");
    }

    private void letPass(JsonNode ticket, int hours) {
        jdbc.sql("""
                        UPDATE ticket SET created_at = created_at - passed, updated_at = updated_at - passed,
                            due_from = due_from - passed, due_at = due_at - passed,
                            waiting_since = waiting_since - passed, resolved_at = resolved_at - passed,
                            waits = (SELECT coalesce(range_agg(tstzrange(lower(w) - passed, upper(w) - passed)), '{}')
                                     FROM unnest(waits) AS w)
                        FROM make_interval(hours => :hours) AS passed WHERE number = :number
                        """)
                .param("hours", hours).param("number", ticket.get("number").asLong()).update();
    }

    private JsonNode create(String priority) {
        return json(post("/api/tickets", requester, """
                {"category": "HARDWARE", "priority": "%s", "subject": "Test", "description": "Test"}"""
                .formatted(priority)));
    }

    private JsonNode reload(JsonNode ticket) {
        return json(get(path(ticket), agent));
    }

    private JsonNode move(JsonNode ticket, String status) {
        return json(put(path(ticket) + "/status", agent, "{\"status\": \"%s\"}".formatted(status)));
    }

    private ResponseSpec classify(JsonNode ticket, String category, String priority) {
        return put(path(ticket) + "/classification", agent,
                "{\"category\": \"%s\", \"priority\": \"%s\"}".formatted(category, priority));
    }

    private static String path(JsonNode ticket) {
        return "/api/tickets/" + ticket.get("number").asLong();
    }

    private static List<String> changes(JsonNode ticket) {
        return ticket.get("history").valueStream().skip(1).map(entry -> "%s %s %s".formatted(
                entry.get("type").asString(), entry.get("from").asString(), entry.get("to").asString())).toList();
    }

    private static OffsetDateTime time(JsonNode ticket, String field) {
        return OffsetDateTime.parse(ticket.get(field).asString());
    }

    private static JsonNode json(ResponseSpec response) {
        return response.expectStatus().is2xxSuccessful().expectBody(JsonNode.class).returnResult().getResponseBody();
    }
}
