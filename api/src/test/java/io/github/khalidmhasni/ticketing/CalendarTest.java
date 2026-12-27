package io.github.khalidmhasni.ticketing;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;

import io.github.khalidmhasni.ticketing.notification.NotificationJob;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;

/** All tests share one calendar, so each one puts back what it found. */
class CalendarTest extends ApiTest {

    private static final String PERIOD = """
            {"nameFr": "Période", "nameAr": "فترة", "nameEn": "Period", "startsOn": "%s", "endsOn": "%s", "schedule": [%s]}""";
    private static final String DAY_OFF = """
            {"nameFr": "Congé", "nameAr": "عطلة", "nameEn": "Day off", "date": "%s", "yearly": %s}""";
    private static final String HOURS = """
            {"day": "%s", "opens": "%s", "closes": "%s"}""";

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private TransactionTemplate transaction;

    @Autowired
    private NotificationJob job;

    private final String admin = admin();
    private final String agent = agent();
    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Demandeur A", "requester");
    private JsonNode original;

    @BeforeEach
    void signIn() {
        original = calendar();
        for (var token : List.of(requester, agent)) {
            get("/api/me", token).expectStatus().isOk();
        }
        jdbc.sql("UPDATE app_user SET entity_id = (SELECT id FROM entity LIMIT 1) WHERE id = ?")
                .param(requesterId).update();
    }

    @AfterEach
    void putBack() {
        change("schedule", "schedule", original.get("schedule").toString());
        change("periods", "periods", original.get("periods").toString());
        change("days-off", "daysOff", original.get("daysOff").toString());
        var restored = calendar();
        for (var part : List.of("schedule", "periods", "daysOff")) {
            assertThat(restored.get(part)).isEqualTo(original.get(part));
        }
    }

    @Test
    void calendarStartsWithTheUsualWeekAndTheFixedDaysOff() {
        assertThat(original.get("schedule").valueStream().map(JsonNode::toString)).containsExactlyElementsOf(
                Stream.of("MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY")
                        .map(day -> HOURS.formatted(day, "08:30", "16:30").replace(" ", "")).toList());
        assertThat(original.get("periods")).isEmpty();
        assertThat(original.get("daysOff").valueStream().map(day -> day.get("date").asString().substring(5)))
                .containsExactly("01-01", "01-11", "01-14", "05-01", "07-30", "08-14", "08-20", "08-21", "10-31",
                        "11-06", "11-18");
        assertThat(original.get("daysOff").valueStream()).allMatch(day -> day.get("yearly").asBoolean());
    }

    /** Local times. 10 June 2026 is a Wednesday. */
    @ParameterizedTest
    @CsvSource({
            "the next day,                2026-06-10 09:00, 8,  , 2026-06-11 09:00",
            "a full day ends at closing,  2026-06-10 08:30, 8,  , 2026-06-10 16:30",
            "opened before the opening,   2026-06-10 05:00, 4,  , 2026-06-10 12:30",
            "opened at closing time,      2026-06-10 16:30, 4,  , 2026-06-11 12:30",
            "opened at night,             2026-06-10 22:00, 4,  , 2026-06-11 12:30",
            "opened on a Saturday,        2026-06-13 11:00, 4,  , 2026-06-15 12:30",
            "over the weekend,            2026-06-12 15:30, 4,  , 2026-06-15 11:30",
            "yearly day off,              2027-01-13 16:00, 1,  , 2027-01-15 09:00",
            "opened on a day off,         2026-11-18 10:00, 1,  , 2026-11-19 09:30",
            "other hours over new year,   2026-12-31 13:00, 8,  , 2027-01-05 13:00",
            "break; then the usual week,  2027-01-08 11:00, 4,  , 2027-01-12 10:30",
            "closed for two weeks,        2026-07-31 16:00, 1,  , 2026-08-17 09:00",
            "the clocks change,           2026-03-19 14:00, 4,  , 2026-03-23 11:30",
            "waited two days,             2026-06-10 09:00, 8, '{[2026-06-10 10:00,2026-06-12 10:00)}', 2026-06-15 09:00",
            "waited one night,            2026-06-10 09:00, 8, '{[2026-06-10 17:00,2026-06-11 08:00)}', 2026-06-11 09:00",
    })
    void dueDateCountsWorkingTimeOnly(String description, String from, int hours, String waits, String due) {
        change("periods", "periods", "[" + String.join(",",
                PERIOD.formatted("2026-02-18", "2026-03-19", week("09:00", "15:00")),
                PERIOD.formatted("2026-08-03", "2026-08-16", ""),
                PERIOD.formatted("2026-12-21", "2027-01-08", String.join(",",
                        HOURS.formatted("FRIDAY", "14:00", "15:00"), HOURS.formatted("FRIDAY", "10:00", "12:00"),
                        HOURS.formatted("MONDAY", "10:00", "14:00"), HOURS.formatted("TUESDAY", "10:00", "14:00"),
                        HOURS.formatted("WEDNESDAY", "10:00", "14:00"), HOURS.formatted("THURSDAY", "10:00", "14:00"))))
                + "]");
        addDayOff("2026-03-20");
        var number = create();
        transaction.executeWithoutResult(status -> {
            jdbc.sql("SET LOCAL TIME ZONE 'Africa/Casablanca'").update();
            count(number, "'" + from + "'", hours);
            jdbc.sql("UPDATE ticket SET waits = coalesce(:waits, '{}')::tstzmultirange WHERE number = :number")
                    .param("waits", waits).param("number", number).update();
            calculate(number);
        });

        assertThat(localDueDate(number)).as(description).isEqualTo(due);
    }

    /** Opened on Wednesday 10 June 2026 at 9:00 with 8 hours, so without a day it is due on Thursday at 9:00. */
    @ParameterizedTest
    @CsvSource({
            "the evening before,            2026-06-16, , 2026-06-15 16:30, false",
            "before the weekend,            2026-06-15, , 2026-06-12 16:30, false",
            "on a day without work,         2026-06-21, , 2026-06-19 16:30, false",
            "after a day off and Ramadan hours, 2026-06-25, , 2026-06-23 15:00, false",
            "in another year,               2027-05-02, , 2027-04-30 16:30, false",
            "too soon,                      2026-06-11, , 2026-06-11 09:00, true",
            "the same day,                  2026-06-10, , 2026-06-11 09:00, true",
            "a wait that ends before it,    2026-06-16, '{[2026-06-10 10:00,2026-06-12 10:00)}', 2026-06-15 16:30, false",
            "a wait that goes beyond it,    2026-06-12, '{[2026-06-10 10:00,2026-06-12 10:00)}', 2026-06-15 09:00, true",
    })
    void neededDayPostponesTheDueDateAndNeverBringsItForward(String description, String day, String waits, String due,
            boolean tooSoon) {
        change("periods", "periods", "[" + PERIOD.formatted("2026-06-22", "2026-06-26", week("09:00", "15:00")) + "]");
        addDayOff("2026-06-24");
        var number = create();
        transaction.executeWithoutResult(status -> {
            jdbc.sql("SET LOCAL TIME ZONE 'Africa/Casablanca'").update();
            count(number, "'2026-06-10 09:00'", 8);
            jdbc.sql("UPDATE ticket SET needed_on = :day::date, waits = coalesce(:waits, '{}')::tstzmultirange WHERE number = :number")
                    .param("day", day).param("waits", waits).param("number", number).update();
            calculate(number);
        });

        assertThat(localDueDate(number)).as(description).isEqualTo(due);
        assertThat(ticket(number).get("neededBeforeDue").asBoolean()).as(description).isEqualTo(tooSoon);
    }

    @Test
    void newDayOffMovesTheEveningBeforeTheNeededDay() {
        var number = create();
        count(number, "'2026-06-10 09:00 Africa/Casablanca'", 8);
        jdbc.sql("UPDATE ticket SET needed_on = '2026-06-19' WHERE number = ?").param(number).update();
        calculate(number);
        assertThat(localDueDate(number)).isEqualTo("2026-06-18 16:30");

        addDayOff("2026-06-18");

        assertThat(localDueDate(number)).isEqualTo("2026-06-17 16:30");
    }

    /** The night of 21 March 2026, Morocco went from UTC to UTC+1. */
    @Test
    void openingFollowsTheClocksOfMorocco() {
        assertThat(jdbc.sql("""
                        SELECT to_char(opens AT TIME ZONE 'UTC', 'DD HH24:MI')
                        FROM working_slots('2026-03-20', '2026-03-23') ORDER BY opens""").query(String.class).list())
                .containsExactly("20 08:30", "23 07:30");
    }

    @Test
    void changeMovesOnlyTheTicketsThatAreNotResolved() {
        var open = create();
        var waiting = create();
        var resolved = create();
        var statuses = List.of("IN_PROGRESS", "WAITING", "RESOLVED");
        for (var number : List.of(open, waiting, resolved)) {
            count(number, "'2026-06-10 09:00 Africa/Casablanca'", 8);
            jdbc.sql("UPDATE ticket SET status = ? WHERE number = ?")
                    .params(statuses.get(List.of(open, waiting, resolved).indexOf(number)), number).update();
            calculate(number);
        }
        var before = ticket(open);

        var changed = addDayOff("2026-06-11");

        assertThat(changed.get("version").asInt()).isEqualTo(original.get("version").asInt() + 1);
        assertThat(changed).isEqualTo(calendar());
        assertThat(localDueDate(open)).isEqualTo("2026-06-12 09:00");
        assertThat(localDueDate(waiting)).isEqualTo("2026-06-12 09:00");
        assertThat(localDueDate(resolved)).isEqualTo("2026-06-11 09:00");
        for (var field : List.of("version", "updatedAt", "history")) {
            assertThat(ticket(open).get(field)).as(field).isEqualTo(before.get(field));
        }
    }

    @Test
    void ticketKeepsTheHoursItWasGiven() {
        var number = create();
        count(number, "'2026-06-10 09:00 Africa/Casablanca'", 3);

        addDayOff("2026-06-11");

        assertThat(localDueDate(number)).isEqualTo("2026-06-10 12:00");
    }

    @Test
    void onlyOneOfSeveralAdministratorsWins() throws Exception {
        var body = "{\"version\": %d, \"daysOff\": []}".formatted(original.get("version").asInt());
        Callable<ResponseSpec> request = () -> put("/api/calendar/days-off", admin, body);
        var statuses = new ArrayList<Integer>();
        try (var executor = Executors.newFixedThreadPool(8)) {
            for (var response : executor.invokeAll(Collections.nCopies(8, request))) {
                statuses.add(response.get().returnResult(String.class).getStatus().value());
            }
        }

        assertThat(statuses).containsOnly(200, 409).containsOnlyOnce(200);
        assertThat(calendar().get("version").asInt()).isEqualTo(original.get("version").asInt() + 1);
        expectProblem(put("/api/calendar/periods", admin,
                "{\"version\": %d, \"periods\": []}".formatted(original.get("version").asInt())), CONFLICT);
    }

    @Test
    void ticketOpenedDuringAChangeGetsTheNewDueDate() {
        var created = transaction.execute(status -> {
            jdbc.sql("UPDATE calendar SET version = version + 1").update();
            jdbc.sql("""
                    INSERT INTO calendar_period (name_fr, name_ar, name_en, starts_on, ends_on)
                    VALUES ('Test', 'Test', 'Test', current_date - 1, current_date + 100)""").update();
            var request = CompletableFuture.supplyAsync(this::create);
            assertTimeoutPreemptively(Duration.ofSeconds(20), () -> {
                while (jdbc.sql("SELECT count(*) FROM pg_locks WHERE NOT granted AND relation = 'calendar'::regclass")
                        .query(Integer.class).single() == 0) {
                    assertThat(request).isNotDone();
                    Thread.sleep(20);
                }
            });
            return request;
        });

        var number = created.orTimeout(20, TimeUnit.SECONDS).join();
        assertThat(jdbc.sql("SELECT due_at > now() + interval '99 days' FROM ticket WHERE number = ?").param(number)
                .query(Boolean.class).single()).isTrue();
    }

    @Test
    void movedDueDateIsAnnouncedAgainOnlyIfTheTicketWasNotOverdueInBetween() {
        var number = create();
        count(number, "now() - interval '70 days'", 8);
        calculate(number);
        job.run();
        assertThat(announcements(number)).isEqualTo(1);

        var before = localDueDate(number);
        close(-71, -50);
        assertThat(localDueDate(number)).isGreaterThan(before);
        assertThat(ticket(number).get("overdue").asBoolean()).isTrue();
        job.run();
        assertThat(announcements(number)).isEqualTo(1);

        close(-71, 30);
        assertThat(ticket(number).get("overdue").asBoolean()).isFalse();
        change("periods", "periods", "[]");
        assertThat(localDueDate(number)).isEqualTo(before);
        job.run();
        assertThat(announcements(number)).isEqualTo(2);

        for (var status : List.of("IN_PROGRESS", "WAITING", "IN_PROGRESS")) {
            put("/api/tickets/" + number + "/status", agent, "{\"status\": \"%s\"}".formatted(status))
                    .expectStatus().isOk();
        }
        job.run();
        assertThat(announcements(number)).isEqualTo(3);
    }

    @Test
    void invalidCalendarIsRefused() {
        var entries = auditEntries();
        var monday = HOURS.formatted("MONDAY", "08:30", "16:30");
        for (var schedule : List.of("null", "[]", "[null]",
                "[" + HOURS.formatted("MONDAY", "08:30", "13:29") + "]",
                "[" + HOURS.formatted("MONDAY", "16:30", "08:30") + "]",
                "[" + HOURS.formatted("MONDAY", "08:30", "24:00") + "]",
                "[" + HOURS.formatted("LUNDI", "08:30", "16:30") + "]",
                "[" + monday + "," + HOURS.formatted("MONDAY", "16:29", "18:00") + "]",
                "[" + String.join(",", Collections.nCopies(29, monday)) + "]")) {
            refuse("schedule", "schedule", schedule);
        }
        for (var periods : List.of("null", "[null]",
                "[" + PERIOD.formatted("2026-06-02", "2026-06-01", "") + "]",
                "[" + PERIOD.formatted("2026-01-01", "2027-01-02", "") + "]",
                "[" + PERIOD.formatted("1999-12-31", "2000-01-02", "") + "]",
                "[" + PERIOD.formatted("2026-06-31", "2026-07-02", "") + "]",
                "[" + PERIOD.formatted("2026-06-01", "2026-06-02", HOURS.formatted("MONDAY", "10:00", "09:00")) + "]",
                "[" + PERIOD.formatted("2026-06-01", "2026-06-02", "").replace("Period", " ") + "]",
                "[" + PERIOD.formatted("2026-06-01", "2026-06-10", "") + ","
                        + PERIOD.formatted("2026-06-10", "2026-06-20", "") + "]")) {
            refuse("periods", "periods", periods);
        }
        var dayOff = DAY_OFF.formatted("2026-06-01", "false");
        for (var daysOff : List.of("null", "[" + DAY_OFF.formatted("2101-01-01", "false") + "]",
                "[" + DAY_OFF.formatted("2026-06-01", "null") + "]",
                "[" + String.join(",", Collections.nCopies(201, dayOff)) + "]")) {
            refuse("days-off", "daysOff", daysOff);
        }
        expectProblem(put("/api/calendar/days-off", admin, "{\"daysOff\": []}"), BAD_REQUEST);
        assertThat(calendar()).isEqualTo(original);
        assertThat(auditEntries()).isEqualTo(entries);

        addDayOff("2026-06-01");
        assertThat(auditEntries()).isEqualTo(entries + 1);
    }

    /** The first ticket waited 8 working hours, before and after a reopening; the second one was resolved in time. */
    @Test
    void existingHoursAndTicketsAreConverted() {
        OWNER.sql("CREATE DATABASE before_calendar").update();
        var database = new DriverManagerDataSource(
                POSTGRES.getJdbcUrl().replace("/" + POSTGRES.getDatabaseName(), "/before_calendar"),
                POSTGRES.getUsername(), POSTGRES.getPassword());
        var old = JdbcClient.create(database);
        Flyway.configure().dataSource(database).target("11").load().migrate();
        old.sql("""
                INSERT INTO app_user (id, name, role) VALUES (gen_random_uuid(), 'Demandeur A', 'REQUESTER');
                INSERT INTO ticket (entity_id, requester_id, category, priority, status, subject, description,
                                    created_at, due_from, due_at, resolved_at)
                SELECT (SELECT id FROM entity LIMIT 1), id, 'OTHER', 'HIGH', status, 'Test', 'Test',
                       '2026-06-01 08:00Z', '2026-06-13 09:00Z', '2026-06-14 09:00Z', resolved_at::timestamptz
                FROM app_user, (VALUES (1, 'IN_PROGRESS', NULL), (2, 'RESOLVED', '2026-06-13 10:00Z'))
                    AS t (position, status, resolved_at)
                ORDER BY position;
                INSERT INTO ticket_history (ticket_number, actor_id, actor_name, type, old_value, new_value, at)
                SELECT 1, id, name, 'STATUS', old, new, at::timestamptz
                FROM app_user, (VALUES
                    (1, 'NEW', 'IN_PROGRESS', '2026-06-01 08:00Z'),
                    (2, 'IN_PROGRESS', 'WAITING', '2026-06-01 09:00Z'),
                    (3, 'WAITING', 'IN_PROGRESS', '2026-06-02 09:00Z'),
                    (4, 'IN_PROGRESS', 'RESOLVED', '2026-06-02 10:00Z'),
                    (5, 'RESOLVED', 'IN_PROGRESS', '2026-06-11 08:00Z'),
                    (6, 'IN_PROGRESS', 'WAITING', '2026-06-11 09:00Z'),
                    (7, 'WAITING', 'IN_PROGRESS', '2026-06-12 09:00Z')
                ) AS h (position, old, new, at)
                ORDER BY position;
                UPDATE sla SET hours = 8760 WHERE priority = 'NORMAL'
                """).update();

        Flyway.configure().dataSource(database).target("12").load().migrate();

        assertThat(old.sql("SELECT priority || ' ' || hours FROM sla ORDER BY hours").query(String.class).list())
                .containsExactly("URGENT 4", "HIGH 8", "LOW 40", "NORMAL 2000");
        assertThat(old.sql("SELECT to_char(due_at AT TIME ZONE 'UTC', 'DD HH24:MI') FROM ticket ORDER BY number")
                .query(String.class).list()).containsExactly("15 08:00", "14 09:00");
    }

    private JsonNode calendar() {
        return json(get("/api/calendar", requester()));
    }

    private JsonNode change(String path, String part, String value) {
        return json(replace(path, part, value));
    }

    private void refuse(String path, String part, String value) {
        expectProblem(replace(path, part, value), BAD_REQUEST);
    }

    private ResponseSpec replace(String path, String part, String value) {
        return put("/api/calendar/" + path, admin,
                "{\"version\": %d, \"%s\": %s}".formatted(calendar().get("version").asInt(), part, value));
    }

    private JsonNode addDayOff(String date) {
        var daysOff = Stream.concat(original.get("daysOff").valueStream().map(JsonNode::toString),
                Stream.of(DAY_OFF.formatted(date, "false"))).toList();
        return change("days-off", "daysOff", daysOff.toString());
    }

    /** No working time from one day to another, both counted from today. */
    private void close(int from, int to) {
        var dates = jdbc.sql("SELECT (current_date + n)::text FROM unnest(ARRAY[?, ?]) AS n")
                .params(from, to).query(String.class).list();
        change("periods", "periods", "[" + PERIOD.formatted(dates.get(0), dates.get(1), "") + "]");
    }

    private static String week(String opens, String closes) {
        return String.join(",", Stream.of("MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY")
                .map(day -> HOURS.formatted(day, opens, closes)).toList());
    }

    private long create() {
        return json(post("/api/tickets", requester, """
                {"category": "OTHER", "priority": "HIGH", "subject": "Test", "description": "Test"}"""))
                .get("number").asLong();
    }

    private JsonNode ticket(long number) {
        return json(get("/api/tickets/" + number, agent));
    }

    /** The start is SQL. */
    private void count(long number, String from, int hours) {
        jdbc.sql("UPDATE ticket SET due_from = " + from + ", due_hours = ? WHERE number = ?")
                .params(hours, number).update();
    }

    private void calculate(long number) {
        jdbc.sql("SELECT set_due_dates(?)").param(number).query((row, rowNumber) -> true).single();
    }

    private String localDueDate(long number) {
        return jdbc.sql("""
                        SELECT to_char(due_at AT TIME ZONE 'Africa/Casablanca', 'YYYY-MM-DD HH24:MI')
                        FROM ticket WHERE number = ?""").param(number).query(String.class).single();
    }

    /** The agent of this test is one of those told about a ticket without an assignee. */
    private long announcements(long number) {
        return json(get("/api/notifications", agent)).valueStream()
                .filter(notification -> notification.get("ticketNumber").asLong() == number)
                .filter(notification -> notification.get("type").asString().equals("OVERDUE")).count();
    }

    private long auditEntries() {
        return jdbc.sql("SELECT count(*) FROM audit_log WHERE path LIKE '/api/calendar/%'")
                .query(Long.class).single();
    }

    private static JsonNode json(ResponseSpec response) {
        return response.expectStatus().is2xxSuccessful().expectBody(JsonNode.class).returnResult().getResponseBody();
    }
}
