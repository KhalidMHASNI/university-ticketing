package io.github.khalidmhasni.ticketing;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.LongStream;
import java.util.stream.Stream;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/** One problem that many people report. Each test has its own two requesters, each with their own entity. */
class LinkedTicketTest extends ApiTest {

    private static final String SECRET = "Panne confidentielle";

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private TransactionTemplate transaction;

    private final UUID agentId = UUID.randomUUID();
    private final String agent = KEYCLOAK.token(agentId, "Agent A", "agent");
    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Demandeur A", "requester");
    private final UUID otherId = UUID.randomUUID();
    private final String other = KEYCLOAK.token(otherId, "Demandeur B", "requester");
    private UUID otherEntity;

    @BeforeEach
    void signIn() {
        get("/api/me", agent).expectStatus().isOk();
        attach(requesterId, requester);
        otherEntity = attach(otherId, other);
    }

    @Test
    void openTicketsAreResolvedAndThenClosedWithTheirMainTicket() {
        var main = create(other);
        var fresh = create(requester);
        var waiting = create(requester);
        move(waiting, agent, "IN_PROGRESS");
        move(waiting, agent, "WAITING");
        // Waiting ever since it was opened: a wait of some milliseconds would count for nothing on a day off
        jdbc.sql("""
                UPDATE ticket SET due_from = now() - interval '30 days', waiting_since = now() - interval '30 days',
                    due_at = now() - interval '20 days' WHERE number = ?""").param(waiting).update();
        var alone = create(requester);
        var dueBefore = dueAt(waiting);
        link(main, fresh, waiting).expectStatus().isOk();
        move(main, agent, "IN_PROGRESS");
        var version = ticket(fresh, agent).get("version").asInt();
        forgetNotifications();

        move(main, agent, "RESOLVED");

        assertThat(statuses(main, fresh, waiting, alone)).containsExactly("RESOLVED", "RESOLVED", "RESOLVED", "NEW");
        assertThat(ticket(fresh, agent).get("version").asInt()).isEqualTo(version + 1);
        assertThat(history(fresh, requester)).containsExactly("CREATED null NEW", "STATUS NEW RESOLVED");
        assertThat(history(waiting, requester)).endsWith("STATUS WAITING RESOLVED");
        assertThat(dueAt(waiting)).isAfter(dueBefore);
        // The same moment for all: differences would tell how many there are
        assertThat(jdbc.sql("SELECT count(DISTINCT resolved_at) FROM ticket WHERE number IN (?, ?, ?)")
                .params(main, fresh, waiting).query(Long.class).single()).isEqualTo(1);
        // One for each person, though two tickets of the first one changed
        assertThat(notifications()).containsExactlyInAnyOrder(requesterId + " " + fresh, otherId + " " + main);

        forgetNotifications();
        move(main, agent, "CLOSED");
        assertThat(statuses(main, fresh, waiting, alone)).containsExactly("CLOSED", "CLOSED", "CLOSED", "NEW");
        assertThat(notifications()).containsExactlyInAnyOrder(requesterId + " " + fresh, otherId + " " + main);
    }

    /** Everything a requester can read is compared before and after: only the yes or no may differ, also not the order. */
    @Test
    void requesterOnlyLearnsThatTheirTicketIsPartOfAWiderProblem() {
        var main = create(other);
        jdbc.sql("UPDATE ticket SET subject = ? WHERE number = ?").params(SECRET, main).update();
        var mine = create(requester);
        create(requester);
        var third = create(other);
        post("/api/tickets/%d/messages".formatted(mine), agent, "{\"body\": \"Test\"}").expectStatus().isOk();
        create(requester);
        var paths = List.of("/api/tickets/" + mine, "/api/tickets", "/api/tickets?sort=CREATED", "/api/tickets?sort=DUE",
                "/api/tickets?sort=PRIORITY", "/api/tickets?q=" + SECRET, "/api/tickets?q=" + main,
                "/api/tickets?mainNumber=" + main, "/api/stats", "/api/notifications", "/api/notifications/unread-count");
        var before = paths.stream().map(path -> json(get(path, requester))).toList();
        var mainBefore = ticket(main, other);
        assertThat(before.toString()).contains("\"widerProblem\":false", "REPLY").doesNotContain("\"widerProblem\":true");

        link(main, mine, third).expectStatus().isOk();

        assertThat(ticket(mine, requester).get("widerProblem").asBoolean()).isTrue();
        assertThat(ticket(main, other).get("widerProblem").asBoolean()).isTrue();
        for (int i = 0; i < paths.size(); i++) {
            assertThat(withoutTheYes(json(get(paths.get(i), requester)))).as(paths.get(i)).isEqualTo(before.get(i));
        }
        assertThat(withoutTheYes(ticket(main, other))).isEqualTo(mainBefore);
        var staff = ticket(mine, agent);
        assertThat(staff.get("mainTicket").get("number").asLong()).isEqualTo(main);
        assertThat(staff.get("mainTicket").get("subject").asString()).isEqualTo(SECRET);
        assertThat(staff.get("mainTicket").get("entity").get("id").asString()).isEqualTo(otherEntity.toString());
        assertThat(linked(main)).containsExactly(mine, third);
        assertThat(history(mine, agent)).endsWith("LINKED null " + main);

        move(main, agent, "IN_PROGRESS");
        move(main, agent, "RESOLVED");
        var after = ticket(mine, requester);
        assertThat(after.toString()).doesNotContain(SECRET, "LINKED", otherEntity.toString());
        assertThat(after.get("mainTicket").isNull()).isTrue();
        assertThat(after.get("linkedTickets")).isEmpty();
        assertThat(ticket(main, other).get("linkedTickets")).isEmpty();
        assertThat(historyIds(mine, requester)).containsExactly(1, 2, 3, 4);
        assertThat(json(get("/api/notifications", requester)).valueStream().map(n -> n.get("ticketNumber").asLong()))
                .containsOnly(mine);
    }

    @Test
    void oneClickOnAnAnnouncementOpensALinkedTicketAndNeverASecondOne() {
        var main = create(other);
        jdbc.sql("UPDATE ticket SET subject = ?, priority = 'URGENT' WHERE number = ?").params(SECRET, main).update();
        var announcement = announce(main);
        assertThat(shown(announcement, agent).get("mainNumber").asLong()).isEqualTo(main);
        assertThat(shown(announcement, agent).get("canReport").asBoolean()).isFalse();
        var before = shown(announcement, requester);
        assertThat(before.get("canReport").asBoolean()).isTrue();
        assertThat(before.get("ticketNumber").isNull()).isTrue();
        assertThat(before.get("mainNumber").isNull()).isTrue();
        // The main ticket is the one of the other requester about it
        assertThat(shown(announcement, other).get("ticketNumber").asLong()).isEqualTo(main);
        forgetNotifications();

        assertThat(simultaneously(() -> report(announcement, requester), () -> report(announcement, requester)))
                .containsExactly(200, 200);

        assertThat(linked(main)).hasSize(1);
        var number = linked(main).getFirst();
        assertThat(jdbc.sql("SELECT count(*) FROM notification").query(Long.class).single()).isZero();
        var mine = ticket(number, requester);
        assertThat(mine.toString()).doesNotContain(SECRET, "LINKED", "URGENT", otherEntity.toString());
        assertThat(mine.get("subject").asString()).hasSize(150).startsWith("خلل").endsWith("…");
        assertThat(mine.get("description").asString()).hasSize(203);
        assertThat(mine.get("category").asString()).isEqualTo("NETWORK");
        assertThat(mine.get("widerProblem").asBoolean()).isTrue();
        assertThat(history(number, agent)).containsExactly("CREATED null NEW", "LINKED null " + main);
        var after = shown(announcement, requester);
        assertThat(after.get("canReport").asBoolean()).isFalse();
        assertThat(after.get("ticketNumber").asLong()).isEqualTo(number);

        // Also not after an agent has taken it off the main ticket, or the problem is solved
        unlink(number).expectStatus().isOk();
        move(main, agent, "IN_PROGRESS");
        move(main, agent, "RESOLVED");
        assertThat(json(report(announcement, requester)).get("number").asLong()).isEqualTo(number);
        assertThat(json(get("/api/tickets", requester)).get("totalItems").asLong()).isEqualTo(1);
    }

    @Test
    void onlyAnOpenAnnouncedProblemCanBeReported() {
        var main = create(other);
        var announcement = announce(main);
        var linked = create(other);
        link(main, linked).expectStatus().isOk();
        for (var wrong : List.of(linked, 0L)) {
            expectProblem(post("/api/announcements", admin(), announcement(wrong, "2026-01-01T00:00:00Z")), BAD_REQUEST);
            expectProblem(edit(announcement, announcement(wrong, "2026-01-01T00:00:00Z")), BAD_REQUEST);
        }
        var stranger = KEYCLOAK.token(UUID.randomUUID(), "Demandeur C", "requester");
        assertThat(shown(announcement, stranger).get("canReport").asBoolean()).isFalse();
        expectProblem(report(announcement, stranger), FORBIDDEN);

        force(main, "RESOLVED");
        assertThat(shown(announcement, requester).get("canReport").asBoolean()).isFalse();
        expectProblem(report(announcement, requester), CONFLICT);
        // Its text can still be changed
        edit(announcement, announcement(main, "2026-01-01T00:00:00Z")).expectStatus().isOk();
        force(main, "NEW");
        edit(announcement, announcement(main, "2099-01-01T00:00:00Z")).expectStatus().isOk();
        expectProblem(report(announcement, requester), NOT_FOUND);
        edit(announcement, announcement(null, "2026-01-01T00:00:00Z")).expectStatus().isOk();
        expectProblem(report(announcement, requester), NOT_FOUND);
        assertThat(json(get("/api/tickets", requester)).get("totalItems").asLong()).isZero();
    }

    private String announce(long main) {
        return json(post("/api/announcements", admin(), announcement(main, "2026-01-01T00:00:00Z"))).get("id").asString();
    }

    private ResponseSpec edit(String id, String announcement) {
        var version = json(get("/api/announcements?all=true", admin())).valueStream()
                .filter(one -> one.get("id").asString().equals(id)).findFirst().orElseThrow().get("version").asInt();
        return put("/api/announcements/" + id, admin(), withVersion(announcement, version));
    }

    private static String announcement(Long main, String startsAt) {
        return """
                {"level": "OUTAGE", "textFr": "Panne", "textAr": "%s", "textEn": "Outage", "startsAt": "%s", "endsAt": null,
                 "mainNumber": %s}""".formatted("خلل".concat("x".repeat(200)), startsAt, main);
    }

    private ResponseSpec report(String announcement, String token) {
        return post("/api/announcements/%s/tickets".formatted(announcement), token, "{\"language\": \"AR\"}");
    }

    private JsonNode shown(String announcement, String token) {
        return json(get("/api/announcements", token)).valueStream()
                .filter(one -> one.get("id").asString().equals(announcement)).findFirst().orElseThrow();
    }

    @Test
    void refusalNamesEveryTicketInTheWayAndLinksNone() {
        var main = create(other);
        var good = create(requester);
        var closed = create(requester);
        force(closed, "CLOSED");
        var elsewhere = create(requester);
        var otherMain = create(requester);
        link(otherMain, elsewhere).expectStatus().isOk();

        assertThat(refusals(link(main, good, 0, closed, elsewhere, otherMain))).containsExactly(
                "0 UNKNOWN", closed + " NOT_OPEN", elsewhere + " LINKED_ELSEWHERE", otherMain + " HAS_LINKED_TICKETS");
        assertThat(refusals(link(main, good, main))).containsExactly(main + " SAME_TICKET");
        assertThat(refusals(link(elsewhere, good))).containsExactly(elsewhere + " LINKED_ELSEWHERE");
        for (var status : List.of("RESOLVED", "CLOSED")) {
            force(main, status);
            assertThat(refusals(link(main, good))).containsExactly(main + " NOT_OPEN");
        }
        assertThat(ticket(good, agent).get("mainTicket").isNull()).isTrue();
        assertThat(history(good, agent)).containsExactly("CREATED null NEW");
        expectProblem(link(0, good), NOT_FOUND);
        for (var numbers : List.of("[]", "null", "[null]", "[\"x\"]",
                LongStream.rangeClosed(1, 101).boxed().toList().toString())) {
            expectProblem(post("/api/tickets/%d/linked".formatted(main), agent, "{\"numbers\": %s}".formatted(numbers)),
                    BAD_REQUEST);
        }
    }

    @Test
    void hundredTicketsAreLinkedAtOnceAndAgainWithoutEffect() {
        var main = create(other);
        var numbers = jdbc.sql("""
                        INSERT INTO ticket (entity_id, requester_id, category, priority, subject, description, due_at)
                        SELECT ?, ?, 'OTHER', 'LOW', 'Test', 'Test', now() FROM generate_series(1, 100) RETURNING number
                        """).params(otherEntity, otherId).query(Long.class).list().stream().sorted().toList();
        var array = numbers.stream().mapToLong(Long::longValue).toArray();

        link(main, array).expectStatus().isOk();
        link(main, array).expectStatus().isOk();

        assertThat(linked(main)).isEqualTo(numbers);
        assertThat(history(numbers.getFirst(), agent)).containsExactly("LINKED null " + main);
        assertThat(json(get("/api/tickets?mainNumber=" + main, agent)).get("totalItems").asInt()).isEqualTo(100);
        var csv = get("/api/tickets/export?mainNumber=" + main, agent).expectStatus().isOk()
                .expectBody(String.class).returnResult().getResponseBody();
        assertThat(csv.lines().skip(1)).hasSize(100).allMatch(row -> row.endsWith(";\"" + main + "\";"));
        expectProblem(get("/api/tickets?mainNumber=x", agent), BAD_REQUEST);
    }

    @Test
    void reopenedTicketIsNoLongerLinked() {
        var main = create(other);
        var byRequester = create(requester);
        var byAgent = create(requester);
        var still = create(requester);
        link(main, byRequester, byAgent, still).expectStatus().isOk();
        move(main, agent, "IN_PROGRESS");
        move(main, agent, "RESOLVED");

        move(byRequester, requester, "IN_PROGRESS");
        move(byAgent, agent, "IN_PROGRESS");
        move(main, other, "IN_PROGRESS");

        assertThat(linked(main)).containsExactly(still);
        assertThat(statuses(main, byRequester, byAgent, still))
                .containsExactly("IN_PROGRESS", "IN_PROGRESS", "IN_PROGRESS", "RESOLVED");
        assertThat(ticket(byRequester, requester).get("widerProblem").asBoolean()).isFalse();
        assertThat(history(byRequester, agent)).contains("UNLINKED " + main + " null");
        move(main, agent, "RESOLVED");
        assertThat(statuses(byRequester, byAgent)).containsExactly("IN_PROGRESS", "IN_PROGRESS");
    }

    @Test
    void agentTakesATicketOffItsMainTicket() {
        var main = create(other);
        var number = create(requester);
        link(main, number).expectStatus().isOk();

        unlink(number).expectStatus().isOk().expectBody().jsonPath("$.mainTicket").isEmpty();
        unlink(number).expectStatus().isOk();

        assertThat(history(number, agent)).containsExactly(
                "CREATED null NEW", "LINKED null " + main, "UNLINKED " + main + " null");
        assertThat(ticket(main, other).get("widerProblem").asBoolean()).isFalse();
        force(number, "CLOSED");
        expectProblem(unlink(number), CONFLICT);
        expectProblem(unlink(0), NOT_FOUND);
        // Daily work of the agents, whose record is the history
        assertThat(jdbc.sql("SELECT count(*) FROM audit_log WHERE actor_id = ? AND ticket_number IS NULL").param(agentId).query(Long.class).single())
                .isZero();
    }

    @Test
    void replyThatResolvesTheMainTicketResolvesTheLinkedOnes() {
        var main = create(other);
        var linked = create(requester);
        var ofTheSamePerson = create(other);
        link(main, linked, ofTheSamePerson).expectStatus().isOk();
        jdbc.sql("DELETE FROM notification").update();

        replyAndResolve(main).expectStatus().isOk();

        assertThat(statuses(main, linked, ofTheSamePerson)).containsOnly("RESOLVED");
        // The reply is only on the main ticket, so only its people are told of a reply
        assertThat(ticket(linked, requester).get("messages")).isEmpty();
        assertThat(jdbc.sql("SELECT recipient_id || ' ' || ticket_number || ' ' || type FROM notification")
                .query(String.class).list())
                .containsExactlyInAnyOrder(otherId + " " + main + " REPLY", requesterId + " " + linked + " STATUS");
    }

    /** While someone has the lower ticket, the main one with its higher number stays free: or two requests deadlock. */
    @ParameterizedTest
    @ValueSource(strings = {"link", "resolve", "reply"})
    void ticketsAreLockedInTheOrderOfTheirNumbers(String operation) {
        var low = create(requester);
        var main = create(other);
        var request = prepare(operation, main, low);

        whileHolding(() -> jdbc.sql("SELECT number FROM ticket WHERE number = ? FOR UPDATE").param(low)
                .query(Long.class).single(), "transactionid", request, main);
    }

    /**
     * PostgreSQL holds the main ticket like this for whoever changes a linked one twice, as a reply to a waiting ticket
     * does. If the two had to wait for each other, one of them would fail.
     */
    @Test
    void mainTicketIsResolvedWhileSomethingHappensOnALinkedOne() {
        var main = create(other);
        link(main, create(requester)).expectStatus().isOk();
        move(main, agent, "IN_PROGRESS");

        transaction.executeWithoutResult(held -> {
            jdbc.sql("SELECT number FROM ticket WHERE number = ? FOR KEY SHARE").param(main).query(Long.class).single();
            assertTimeoutPreemptively(Duration.ofSeconds(5), () -> move(main, agent, "RESOLVED"));
        });
    }

    /** An administrator who changes the calendar holds it and then needs the tickets. */
    @ParameterizedTest
    @ValueSource(strings = {"link", "resolve", "reply"})
    void calendarIsKeptBeforeAnyTicketIsLocked(String operation) {
        var low = create(requester);
        var main = create(other);
        var request = prepare(operation, main, low);

        whileHolding(() -> jdbc.sql("UPDATE calendar SET version = version").update(), "relation", request, low, main);
    }

    /** Or a ticket linked meanwhile would be locked last, whatever its number. */
    @ParameterizedTest
    @ValueSource(strings = {"link", "resolve", "reply"})
    void linksAreKeptBeforeAnyTicketIsLocked(String operation) {
        var low = create(requester);
        var main = create(other);
        var request = prepare(operation, main, low);

        whileHolding(() -> jdbc.sql("SELECT pg_advisory_xact_lock(?)").param(main)
                .query((row, rowNumber) -> true).single(), "advisory", request, low, main);
    }

    /** One level only, also when two agents link two tickets to each other at the same moment. */
    @RepeatedTest(10)
    void twoTicketsCannotBecomeEachOthersMainTicket() {
        var a = create(requester);
        var b = create(other);

        assertThat(simultaneously(() -> link(a, b), () -> link(b, a))).containsExactlyInAnyOrder(200, 409);
        assertThat(linked(a).size() + linked(b).size()).isEqualTo(1);
    }

    /** Whoever is first: no ticket is left open behind a resolved main ticket. */
    @RepeatedTest(10)
    void ticketLinkedWhileTheMainOneIsResolvedIsNotForgotten() {
        var late = create(requester);
        var main = create(other);
        var early = create(requester);
        link(main, early).expectStatus().isOk();
        move(main, agent, "IN_PROGRESS");

        var answers = simultaneously(() -> status(main, agent, "RESOLVED"), () -> link(main, late));

        assertThat(answers.getFirst()).isEqualTo(200);
        assertThat(answers.getLast()).isIn(200, 409);
        var wasLinked = answers.getLast() == 200;
        assertThat(statuses(main, early, late)).containsExactly("RESOLVED", "RESOLVED", wasLinked ? "RESOLVED" : "NEW");
        assertThat(linked(main)).hasSize(wasLinked ? 2 : 1);
    }

    /** Several people write to two tickets at once, so that the real ids of the two are mixed. */
    @Test
    void historyIsNumberedInOrderWithoutGaps() {
        var main = create(other);
        var number = create(requester);
        var second = create(requester);
        var changes = Stream.of(number, second).flatMap(target -> Stream.<Supplier<ResponseSpec>>of(
                () -> link(main, target),
                () -> status(target, agent, "IN_PROGRESS"),
                () -> put("/api/tickets/%d/assignee".formatted(target), agent, "{\"assigneeId\": \"%s\"}".formatted(agentId)),
                () -> put("/api/tickets/%d/classification".formatted(target), agent,
                        "{\"category\": \"OTHER\", \"priority\": \"LOW\"}"))).toList();

        assertThat(simultaneously(changes)).containsOnly(200);

        for (var target : List.of(number, second)) {
            // For staff: created, linked, status, assignee, category and priority
            assertThat(historyIds(target, agent)).containsExactly(1, 2, 3, 4, 5, 6);
            assertThat(historyIds(target, requester)).containsExactly(1, 2, 3, 4, 5);
            assertThat(ticket(target, agent).get("history").valueStream()
                    .map(entry -> OffsetDateTime.parse(entry.get("at").asString()))).isSorted();
        }
    }

    /** Rows as they were before the numbering: with the real ids of two tickets mixed, and nobody's link among them. */
    @Test
    void olderHistoryIsNumberedForItsOwnTicket() {
        var number = create(requester);
        var second = create(requester);
        jdbc.sql("""
                        INSERT INTO ticket_history (ticket_number, actor_id, actor_name, type, old_value, new_value)
                        SELECT CASE n % 2 WHEN 0 THEN :number ELSE :second END, :agentId, 'Agent A', 'PRIORITY', n, n + 2
                        FROM generate_series(1, 20) AS n ORDER BY n
                        """)
                .param("number", number).param("second", second).param("agentId", agentId).update();

        for (var token : List.of(agent, requester)) {
            assertThat(historyIds(number, token)).containsExactly(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11);
            assertThat(history(number, token)).startsWith("CREATED null NEW", "PRIORITY 2 4", "PRIORITY 4 6")
                    .endsWith("PRIORITY 20 22");
            assertThat(history(second, token)).endsWith("PRIORITY 17 19", "PRIORITY 19 21");
        }
    }

    @Test
    void messageKeepsWhatItsAuthorWasWhenTheyWroteIt() {
        var number = create(requester);
        var promoted = KEYCLOAK.token(requesterId, "Demandeur A", "agent");
        for (var token : List.of(requester, agent, promoted)) {
            post("/api/tickets/%d/messages".formatted(number), token, "{\"body\": \"Test\"}").expectStatus().isOk();
        }

        get("/api/me", KEYCLOAK.token(agentId, "Agent A", "requester")).expectStatus().isOk();

        assertThat(ticket(number, promoted).get("messages").valueStream().map(m -> m.get("fromStaff").asBoolean()))
                .containsExactly(false, true, true);
    }

    /** The body says what is right. A is an agent and B a requester now, but once it was the other way round. */
    @Test
    void existingMessagesFollowWhatTheirAuthorsDid() {
        OWNER.sql("CREATE DATABASE before_links").update();
        var database = new DriverManagerDataSource(
                POSTGRES.getJdbcUrl().replace("/" + POSTGRES.getDatabaseName(), "/before_links"),
                POSTGRES.getUsername(), POSTGRES.getPassword());
        var old = JdbcClient.create(database);
        Flyway.configure().dataSource(database).target("12").load().migrate();
        old.sql("""
                INSERT INTO app_user (id, name, role) VALUES
                    (gen_random_uuid(), 'A', 'AGENT'), (gen_random_uuid(), 'B', 'REQUESTER'),
                    (gen_random_uuid(), 'C', 'AGENT'), (gen_random_uuid(), 'D', 'REQUESTER');
                INSERT INTO ticket (entity_id, requester_id, category, priority, subject, description, created_at, due_at)
                SELECT (SELECT id FROM entity LIMIT 1), id, 'OTHER', 'LOW', 'Test', 'Test', at::timestamptz, now()
                FROM app_user JOIN (VALUES (1, 'D', '2026-01-01'), (2, 'A', '2026-01-10')) AS t (n, name, at) USING (name)
                ORDER BY n;
                INSERT INTO ticket_history (ticket_number, actor_id, actor_name, type, old_value, new_value, at)
                SELECT 1, id, name, 'STATUS', 'IN_PROGRESS', 'WAITING', '2026-01-10' FROM app_user WHERE name = 'B';
                INSERT INTO ticket_message (ticket_number, author_id, body, internal, created_at)
                SELECT number, id, body, internal, at::timestamptz
                FROM app_user JOIN (VALUES
                    (1, 1, 'D', 'false', false, '2026-01-02'),
                    (2, 1, 'A', 'false', false, '2026-01-09'),
                    (3, 1, 'A', 'true', false, '2026-01-11'),
                    (4, 1, 'B', 'true', false, '2026-01-09'),
                    (5, 1, 'B', 'false', false, '2026-01-11'),
                    (6, 1, 'C', 'true', false, '2026-01-02'),
                    (7, 1, 'C', 'true', true, '2026-01-02'),
                    (8, 2, 'A', 'false', false, '2026-01-12')
                ) AS m (n, number, name, body, internal, at) USING (name)
                ORDER BY n
                """).update();

        var history = old.sql("SELECT * FROM ticket_history ORDER BY id").query().listOfRows();

        Flyway.configure().dataSource(database).target("13").load().migrate();

        assertThat(old.sql("SELECT * FROM ticket_history ORDER BY id").query().listOfRows()).isEqualTo(history).isNotEmpty();
        assertThat(old.sql("SELECT id || ' ' || body FROM ticket_message WHERE from_staff::text <> body")
                .query(String.class).list()).isEmpty();
        assertThat(old.sql("SELECT count(*) FROM ticket_message").query(Long.class).single()).isEqualTo(8);
    }

    private Supplier<ResponseSpec> prepare(String operation, long main, long low) {
        if (operation.equals("link")) {
            return () -> link(main, low);
        }
        link(main, low).expectStatus().isOk();
        move(main, agent, "IN_PROGRESS");
        return () -> operation.equals("reply") ? replyAndResolve(main) : status(main, agent, "RESOLVED");
    }

    private ResponseSpec replyAndResolve(long number) {
        return post("/api/tickets/%d/messages".formatted(number), agent, "{\"body\": \"Réparé\", \"status\": \"RESOLVED\"}");
    }

    /** Checks that these tickets are free while the request waits for what is held, and that it then succeeds. */
    private void whileHolding(Runnable hold, String lockType, Supplier<ResponseSpec> request, long... free) {
        var answer = transaction.execute(status -> {
            hold.run();
            var running = CompletableFuture.supplyAsync(request);
            assertTimeoutPreemptively(Duration.ofSeconds(20), () -> {
                while (jdbc.sql("SELECT count(*) FROM pg_locks WHERE NOT granted AND locktype = ?").param(lockType)
                        .query(Integer.class).single() == 0) {
                    assertThat(running).isNotDone();
                    Thread.sleep(20);
                }
            });
            for (var number : free) {
                assertThat(jdbc.sql("SELECT number FROM ticket WHERE number = ? FOR UPDATE SKIP LOCKED").param(number)
                        .query(Long.class).optional()).contains(number);
            }
            return running;
        });
        answer.orTimeout(20, TimeUnit.SECONDS).join().expectStatus().isOk();
    }

    @SafeVarargs
    private static List<Integer> simultaneously(Supplier<ResponseSpec>... requests) {
        return simultaneously(List.of(requests));
    }

    private static List<Integer> simultaneously(List<Supplier<ResponseSpec>> requests) {
        var running = requests.stream().map(request -> CompletableFuture.supplyAsync(() ->
                request.get().returnResult(String.class).getStatus().value(), command -> new Thread(command).start())).toList();
        return running.stream().map(answer -> answer.orTimeout(20, TimeUnit.SECONDS).join()).toList();
    }

    private UUID attach(UUID user, String token) {
        get("/api/me", token).expectStatus().isOk();
        var entity = jdbc.sql("INSERT INTO entity (name_fr, name_ar, name_en) VALUES ('Test', 'Test', 'Test') RETURNING id")
                .query(UUID.class).single();
        jdbc.sql("UPDATE app_user SET entity_id = ? WHERE id = ?").params(entity, user).update();
        return entity;
    }

    private long create(String token) {
        return json(post("/api/tickets", token, """
                {"category": "NETWORK", "priority": "HIGH", "subject": "Test", "description": "Test"}"""))
                .get("number").asLong();
    }

    private ResponseSpec link(long main, long... numbers) {
        return post("/api/tickets/%d/linked".formatted(main), agent, "{\"numbers\": [%s]}".formatted(
                LongStream.of(numbers).mapToObj(Long::toString).collect(Collectors.joining(","))));
    }

    private ResponseSpec unlink(long number) {
        return call(HttpMethod.DELETE, "/api/tickets/%d/main".formatted(number), agent, null);
    }

    private ResponseSpec status(long number, String token, String status) {
        return put("/api/tickets/%d/status".formatted(number), token, "{\"status\": \"%s\"}".formatted(status));
    }

    private void move(long number, String token, String status) {
        status(number, token, status).expectStatus().isOk();
    }

    private void force(long number, String status) {
        jdbc.sql("UPDATE ticket SET status = ? WHERE number = ?").params(status, number).update();
    }

    private JsonNode ticket(long number, String token) {
        return json(get("/api/tickets/" + number, token));
    }

    private List<Long> linked(long main) {
        return ticket(main, agent).get("linkedTickets").valueStream().map(t -> t.get("number").asLong()).toList();
    }

    private List<String> statuses(long... numbers) {
        return LongStream.of(numbers).mapToObj(number -> ticket(number, agent).get("status").asString()).toList();
    }

    private List<String> history(long number, String token) {
        return ticket(number, token).get("history").valueStream().map(entry -> "%s %s %s".formatted(
                entry.get("type").asString(), entry.get("from").asString("null"), entry.get("to").asString("null"))).toList();
    }

    private List<Integer> historyIds(long number, String token) {
        return ticket(number, token).get("history").valueStream().map(entry -> entry.get("id").asInt()).toList();
    }

    private OffsetDateTime dueAt(long number) {
        return OffsetDateTime.parse(ticket(number, agent).get("dueAt").asString());
    }

    private void forgetNotifications() {
        jdbc.sql("DELETE FROM notification").update();
    }

    /** Recipient and ticket of each change of status. */
    private List<String> notifications() {
        return jdbc.sql("SELECT recipient_id || ' ' || ticket_number FROM notification WHERE type = 'STATUS'")
                .query(String.class).list();
    }

    private static List<String> refusals(ResponseSpec response) {
        var problem = expectProblem(response, CONFLICT).returnResult().getResponseBodyContent();
        return new JsonMapper().readTree(problem).get("refused").valueStream()
                .map(refusal -> refusal.get("number").asLong() + " " + refusal.get("reason").asString()).toList();
    }

    /** Turns the yes back into a no, on a ticket or on those of a list. */
    private static JsonNode withoutTheYes(JsonNode answer) {
        (answer.has("items") ? answer.get("items").valueStream() : Stream.of(answer))
                .filter(ticket -> ticket.has("widerProblem"))
                .forEach(ticket -> ((ObjectNode) ticket).put("widerProblem", false));
        return answer;
    }

    private static JsonNode json(ResponseSpec response) {
        return response.expectStatus().is2xxSuccessful().expectBody(JsonNode.class).returnResult().getResponseBody();
    }
}
