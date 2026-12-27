package io.github.khalidmhasni.ticketing;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;

/** How the due date is worked out from the day is in CalendarTest. */
class NeededOnTest extends ApiTest {

    @Autowired
    private JdbcClient jdbc;

    private final String agent = agent();
    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Demandeur A", "requester");

    @BeforeEach
    void signIn() {
        for (var token : List.of(requester, agent)) {
            get("/api/me", token).expectStatus().isOk();
        }
        jdbc.sql("""
                WITH new AS (INSERT INTO entity (name_fr, name_ar, name_en) VALUES ('E', 'E', 'E') RETURNING id)
                UPDATE app_user SET entity_id = new.id FROM new WHERE app_user.id = ?""").param(requesterId).update();
    }

    @Test
    void ticketIsDueTheEveningBeforeItIsNeeded() {
        var ticket = create(day(40));

        assertThat(ticket.get("neededOn").asString()).isEqualTo(day(40));
        assertThat(ticket.get("neededBeforeDue").asBoolean()).isFalse();
        assertThat(OffsetDateTime.parse(ticket.get("dueAt").asString())).isEqualTo(jdbc.sql("""
                        SELECT max(closes) FROM working_slots(:day::date - 30, :day::date - 1)""")
                .param("day", day(40)).query(OffsetDateTime.class).single());
        assertThat(create(null).get("neededOn").isNull()).isTrue();
    }

    @Test
    void daysThatMakeNoSenseAreRefused() {
        create(day(0));
        create(oneYearFromNow());
        var ticket = create(day(3));
        for (var day : List.of(quoted(day(-1)), quoted(LocalDate.parse(oneYearFromNow()).plusDays(1).toString()),
                quoted("2027-02-30"), quoted("soon"))) {
            expectProblem(post("/api/tickets", requester, body(day)), BAD_REQUEST);
            expectProblem(correct(ticket, day), BAD_REQUEST);
        }
        expectProblem(put(path(ticket) + "/needed-on", agent, "{}"), BAD_REQUEST);
        var after = reload(ticket);
        for (var field : List.of("neededOn", "dueAt", "version", "updatedAt", "history")) {
            assertThat(after.get(field)).as(field).isEqualTo(ticket.get(field));
        }
    }

    @Test
    void agentCorrectsTheDayAndTheHistoryShowsIt() {
        var ticket = create(null);
        var version = ticket.get("version").asInt();

        var later = json(correct(ticket, quoted(day(50))));
        assertThat(later.get("dueAt").asString()).isGreaterThan(ticket.get("dueAt").asString());
        assertThat(later.get("version").asInt()).isEqualTo(version + 1);
        // The same again changes nothing, whatever the version
        assertThat(json(correct(ticket, quoted(day(50))))).isEqualTo(later);
        json(correct(ticket, quoted(day(1))));
        var without = json(correct(ticket, "null"));

        assertThat(without.get("dueAt")).isEqualTo(ticket.get("dueAt"));
        assertThat(json(get(path(ticket), requester)).get("history").valueStream().skip(1)
                .map(entry -> "%s %s %s".formatted(entry.get("type").asString(), entry.get("from").asString(null),
                        entry.get("to").asString(null))))
                .containsExactly("NEEDED_ON null " + day(50), "NEEDED_ON %s %s".formatted(day(50), day(1)),
                        "NEEDED_ON %s null".formatted(day(1)));
    }

    @Test
    void overdueTicketIsNotPostponedByADay() {
        for (var waits : List.of(false, true)) {
            var ticket = create(null);
            move(ticket, "IN_PROGRESS");
            jdbc.sql("UPDATE ticket SET due_from = due_from - interval '100 days' WHERE number = ?").param(number(ticket)).update();
            jdbc.sql("SELECT set_due_dates(NULL)").query((row, index) -> true).single();
            if (waits) {
                move(ticket, "WAITING");
            }
            var late = reload(ticket);

            expectProblem(correct(ticket, quoted(day(50))), BAD_REQUEST);
            assertThat(reload(ticket)).isEqualTo(late);
        }
    }

    @Test
    void dayThatHasPassedMayStay() {
        var ticket = create(day(1));
        jdbc.sql("UPDATE ticket SET needed_on = needed_on - 10 WHERE number = ?").param(number(ticket)).update();
        json(correct(ticket, quoted(day(-9))));
        expectProblem(correct(ticket, quoted(day(-8))), BAD_REQUEST);
    }

    /** Or an agent could turn a late ticket into one that was in time. */
    @Test
    void dayStaysOnceTheTicketIsResolved() {
        var ticket = create(day(5));
        for (var status : List.of("IN_PROGRESS", "RESOLVED", "CLOSED")) {
            move(ticket, status);
            if (!status.equals("IN_PROGRESS")) {
                expectProblem(correct(ticket, quoted(day(60))), CONFLICT);
            }
        }
    }

    @Test
    void onlyOneOfTwoAgentsWhoSawTheSameTicketWins() throws Exception {
        var ticket = create(day(5));
        Callable<Integer> day = () -> status(put(path(ticket) + "/needed-on", agent, """
                {"neededOn": "%s", "version": %d}""".formatted(day(60), ticket.get("version").asInt())));
        Callable<Integer> priority = () -> status(put(path(ticket) + "/classification", agent, """
                {"category": "OTHER", "priority": "URGENT", "version": %d}""".formatted(ticket.get("version").asInt())));
        try (var executor = Executors.newFixedThreadPool(2)) {
            var answers = executor.invokeAll(List.of(day, priority)).stream().map(future -> future.resultNow()).toList();
            assertThat(answers).containsExactlyInAnyOrder(200, 409);
        }
    }

    @Test
    void ticketResolvedBeforeItsDayIsInTime() {
        var ticket = create(day(30));
        move(ticket, "IN_PROGRESS");
        // Long after the normal due date, and still in time
        jdbc.sql("UPDATE ticket SET due_from = due_from - interval '100 days' WHERE number = ?").param(number(ticket)).update();
        jdbc.sql("SELECT set_due_dates(NULL)").query((row, index) -> true).single();
        assertThat(reload(ticket).get("overdue").asBoolean()).isFalse();
        move(ticket, "RESOLVED");
        assertThat(json(get("/api/stats?days=7", requester)).get("resolvedInTimePercent").asDouble()).isEqualTo(100);
    }

    @Test
    void reopeningAfterTheDayStartsAnew() {
        var ticket = create(day(1));
        for (var status : List.of("IN_PROGRESS", "RESOLVED")) {
            move(ticket, status);
        }
        jdbc.sql("""
                UPDATE ticket SET needed_on = needed_on - 20, due_from = due_from - interval '20 days',
                    due_at = due_at - interval '20 days' WHERE number = ?""").param(number(ticket)).update();

        var reopened = json(put(path(ticket) + "/status", requester, "{\"status\": \"IN_PROGRESS\"}"));

        assertThat(reopened.get("dueAt").asString()).isGreaterThan(reopened.get("updatedAt").asString());
        assertThat(reopened.get("neededBeforeDue").asBoolean()).isFalse();
    }

    @Test
    void agentsFindWhatIsNeededBeforeItIsDue() {
        var early = create(day(60));
        var tomorrow = create(day(1));
        var none = create(null);
        var today = create(day(0));
        var done = create(day(0));
        for (var status : List.of("IN_PROGRESS", "RESOLVED")) {
            move(done, status);
        }
        var entity = "entityId=" + early.get("entity").get("id").asString();

        assertThat(numbers(entity + "&neededBeforeDue=true&sort=NEEDED")).containsExactly(number(today), number(tomorrow));
        assertThat(numbers(entity + "&sort=NEEDED&status=NEW"))
                .containsExactly(number(today), number(tomorrow), number(early), number(none));
        assertThat(numbers(entity + "&neededBeforeDue=&sort=")).hasSize(5);
        // Of so many days, today is the first
        assertThat(numbers(entity + "&neededWithin=1")).containsExactly(number(today));
        assertThat(numbers(entity + "&neededWithin=2&sort=NEEDED")).containsExactly(number(today), number(tomorrow));
        for (var wrong : List.of("0", "367", "x")) {
            expectProblem(get("/api/tickets?neededWithin=" + wrong, agent), BAD_REQUEST);
        }
        move(tomorrow, "IN_PROGRESS");
        assertThat(move(tomorrow, "WAITING").get("neededBeforeDue").asBoolean()).isTrue();
        expectProblem(get("/api/tickets?neededBeforeDue=2", agent), BAD_REQUEST);
    }

    @Test
    void ticketsFromBeforeKeepTheirDueDates() {
        OWNER.sql("CREATE DATABASE before_needed_on").update();
        var database = new DriverManagerDataSource(
                POSTGRES.getJdbcUrl().replace("/" + POSTGRES.getDatabaseName(), "/before_needed_on"),
                POSTGRES.getUsername(), POSTGRES.getPassword());
        var old = JdbcClient.create(database);
        Flyway.configure().dataSource(database).target("13").load().migrate();
        old.sql("""
                INSERT INTO app_user (id, name, role) VALUES (gen_random_uuid(), 'Demandeur A', 'REQUESTER');
                INSERT INTO ticket (entity_id, requester_id, category, priority, subject, description, due_at)
                SELECT (SELECT id FROM entity LIMIT 1), id, 'OTHER', 'HIGH', 'Test', 'Test', now() FROM app_user;
                """).update();
        old.sql("SELECT set_due_dates(NULL)").query((row, index) -> true).single();
        var state = "SELECT concat_ws(' ', due_at, version, updated_at) FROM ticket";
        var before = old.sql(state).query(String.class).single();

        Flyway.configure().dataSource(database).load().migrate();
        old.sql("SELECT set_due_dates(NULL)").query((row, index) -> true).single();

        assertThat(old.sql(state).query(String.class).single()).isEqualTo(before);
    }

    /** In Morocco, counted from today. */
    private String day(int fromToday) {
        return jdbc.sql("SELECT ((now() AT TIME ZONE 'Africa/Casablanca')::date + ?)::text").param(fromToday)
                .query(String.class).single();
    }

    private String oneYearFromNow() {
        return jdbc.sql("SELECT ((now() AT TIME ZONE 'Africa/Casablanca')::date + interval '1 year')::date::text")
                .query(String.class).single();
    }

    private static String quoted(String day) {
        return day == null ? "null" : "\"" + day + "\"";
    }

    private static String body(String day) {
        return """
                {"category": "OTHER", "priority": "NORMAL", "subject": "Test", "description": "Test", "neededOn": %s}"""
                .formatted(day);
    }

    private JsonNode create(String day) {
        return json(post("/api/tickets", requester, body(quoted(day))));
    }

    private ResponseSpec correct(JsonNode ticket, String day) {
        return put(path(ticket) + "/needed-on", agent, "{\"neededOn\": %s}".formatted(day));
    }

    private JsonNode move(JsonNode ticket, String status) {
        return json(put(path(ticket) + "/status", agent, "{\"status\": \"%s\"}".formatted(status)));
    }

    private JsonNode reload(JsonNode ticket) {
        return json(get(path(ticket), agent));
    }

    private List<Long> numbers(String query) {
        return json(get("/api/tickets?" + query, agent)).get("items").valueStream().map(NeededOnTest::number).toList();
    }

    private static long number(JsonNode ticket) {
        return ticket.get("number").asLong();
    }

    private static String path(JsonNode ticket) {
        return "/api/tickets/" + number(ticket);
    }

    private static int status(ResponseSpec response) {
        return response.returnResult(String.class).getStatus().value();
    }

    private static JsonNode json(ResponseSpec response) {
        return response.expectStatus().is2xxSuccessful().expectBody(JsonNode.class).returnResult().getResponseBody();
    }
}
