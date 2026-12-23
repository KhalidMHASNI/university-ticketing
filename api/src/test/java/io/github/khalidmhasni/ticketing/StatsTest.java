package io.github.khalidmhasni.ticketing;

import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.springframework.http.HttpStatus.BAD_REQUEST;

class StatsTest extends ApiTest {

    /** The first moment of the last 7 days. */
    private static final String START = """
            (((now() AT TIME ZONE 'Africa/Casablanca')::date - 6)::timestamp AT TIME ZONE 'Africa/Casablanca')""";

    @Autowired
    private JdbcClient jdbc;

    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Amina", "requester");
    private UUID entity;

    @BeforeEach
    void signIn() {
        entity = newEntity();
        get("/api/me", requester).expectStatus().isOk();
        attach(entity);
    }

    @Test
    void figuresAreThoseOfTheRequestersEntity() {
        // status, priority, category, assigned, created, due, resolved
        insert(entity, "NEW", "URGENT", "NETWORK", false, "now()", "now() - interval '1 minute'", "NULL");
        insert(entity, "IN_PROGRESS", "URGENT", "NETWORK", true, START, "now() + interval '1 day'", "NULL");
        insert(entity, "WAITING", "LOW", "OTHER", true, START + " - interval '1 second'",
                "now() - interval '1 day'", "NULL");
        insert(entity, "RESOLVED", "LOW", "OTHER", false, START + " - interval '10 hours'",
                START + " + interval '1 hour'", START);
        insert(entity, "CLOSED", "LOW", "OTHER", true, START + " - interval '19 hours'",
                START, START + " + interval '1 hour'");
        insert(entity, "CLOSED", "LOW", "OTHER", true, START + " - interval '2 days'",
                "now()", START + " - interval '1 second'");
        insert(newEntity(), "NEW", "HIGH", "WEBSITE", false, "now()", "now() - interval '1 day'", "NULL");

        var stats = stats(requester, 7);

        assertThat(figures(stats)).isEqualTo("open 3, unassigned 1, waiting 1, overdue 1, created 2, resolved 2");
        assertThat(stats.get("averageResolutionHours").asDouble()).isCloseTo(15, within(0.001));
        assertThat(stats.get("resolvedInTimePercent").asDouble()).isEqualTo(50);
        assertThat(counts(stats, "byStatus"))
                .containsExactly("NEW 1", "IN_PROGRESS 1", "WAITING 1", "RESOLVED 1", "CLOSED 2");
        assertThat(counts(stats, "byPriority")).containsExactly("LOW 1", "NORMAL 0", "HIGH 0", "URGENT 2");
        assertThat(counts(stats, "byCategory")).containsExactly(
                "ACCOUNT 0", "NETWORK 2", "HARDWARE 0", "SOFTWARE 0", "WEBSITE 0", "OTHER 0");
        assertThat(stats.get("byEntity")).isEmpty();
        assertThat(stats.get("perDay").valueStream().map(day ->
                day.get("created").asInt() + "/" + day.get("resolved").asInt()))
                .containsExactly("1/2", "0/0", "0/0", "0/0", "0/0", "0/0", "1/0");
    }

    @Test
    void requesterWithoutAnEntityGetsZeros() {
        insert(entity, "NEW", "HIGH", "WEBSITE", false, "now()", "now() - interval '1 day'", "NULL");
        insert(entity, "RESOLVED", "HIGH", "WEBSITE", false, "now()", "now()", "now()");
        attach(null);

        var stats = json("/api/stats", requester);

        assertThat(figures(stats)).isEqualTo("open 0, unassigned 0, waiting 0, overdue 0, created 0, resolved 0");
        for (var name : List.of("averageResolutionHours", "resolvedInTimePercent", "averageRating")) {
            assertThat(stats.get(name).isNull()).as(name).isTrue();
        }
        assertThat(counts(stats, "byStatus")).hasSize(5).allMatch(count -> count.endsWith(" 0"));
        assertThat(counts(stats, "byPriority")).hasSize(4).allMatch(count -> count.endsWith(" 0"));
        assertThat(counts(stats, "byCategory")).hasSize(6).allMatch(count -> count.endsWith(" 0"));
        assertThat(stats.get("byEntity")).isEmpty();
        assertThat(stats.get("perDay")).hasSize(30)
                .allMatch(day -> day.get("created").asInt() == 0 && day.get("resolved").asInt() == 0);
    }

    @Test
    void agentSeesAllEntitiesAndTheTenBusiest() {
        var before = stats(agent(), 7).get("open").asInt();
        // More than the tickets that the other tests leave in one entity
        var busiest = IntStream.range(0, 11).mapToObj(i -> {
            var id = newEntity();
            insert(id, "NEW", "LOW", "OTHER", false, "now()", "now()", "NULL", 1000 - i);
            return id + " " + (1000 - i);
        }).toList();

        var stats = stats(agent(), 7);

        assertThat(stats.get("open").asInt()).isEqualTo(before + 11 * 1000 - 55);
        assertThat(stats.get("byEntity").valueStream().map(item ->
                item.get("entity").get("id").asString() + " " + item.get("count").asInt()))
                .isEqualTo(busiest.subList(0, 10));
    }

    /** Half an hour before midnight in UTC is the next day wherever Morocco was one hour ahead. */
    @Test
    void daysAreThoseOfCasablanca() {
        jdbc.sql("""
                        INSERT INTO ticket (entity_id, requester_id, category, priority, subject, description,
                                            created_at, due_at)
                        SELECT :entity, :requester, 'OTHER', 'LOW', 'Test', 'Test', at, at
                        FROM (SELECT date_trunc('day', now(), 'UTC') - make_interval(hours => 24 * ago, mins => 30) AS at
                              FROM generate_series(0, 360) AS ago) AS evening
                        """)
                .param("entity", entity).param("requester", requesterId).update();

        var created = stats(requester, 365).get("perDay").valueStream()
                .filter(day -> day.get("created").asInt() > 0)
                .map(day -> day.get("date").asString() + " " + day.get("created").asInt()).toList();

        assertThat(created).isEqualTo(jdbc.sql("""
                        SELECT (created_at AT TIME ZONE 'Africa/Casablanca')::date || ' ' || count(*)
                        FROM ticket WHERE entity_id = ?
                        GROUP BY (created_at AT TIME ZONE 'Africa/Casablanca')::date ORDER BY 1
                        """).param(entity).query(String.class).list());
    }

    /** The rating of 1 is too old, and the one of 5 from another entity only counts for the staff. */
    @Test
    void averageRatingIsThatOfThePeriodAndTheEntity() {
        for (var rating : List.of("4, now()", "3, now()", "1, now() - interval '8 days'")) {
            rate(entity, rating);
        }
        rate(newEntity(), "5, now()");

        assertThat(stats(requester, 7).get("averageRating").asDouble()).isEqualTo(3.5);
        assertThat(stats(agent(), 7).get("averageRating").asDouble()).isEqualTo(jdbc.sql(
                "SELECT avg(score)::float8 FROM ticket_rating WHERE at > now() - interval '5 days'")
                .query(Double.class).single());
    }

    private void rate(UUID entityId, String scoreAndTime) {
        jdbc.sql("""
                        WITH rated AS (
                            INSERT INTO ticket (entity_id, requester_id, category, priority, subject, description, due_at)
                            VALUES (:entity, :requester, 'OTHER', 'LOW', 'Test', 'Test', now()) RETURNING number
                        )
                        INSERT INTO ticket_rating (ticket_number, score, at) SELECT number, %s FROM rated
                        """.formatted(scoreAndTime))
                .param("entity", entityId).param("requester", requesterId).update();
    }

    @ParameterizedTest
    @ValueSource(strings = {"6", "366", "abc"})
    void invalidPeriodIsRejected(String days) {
        expectProblem(get("/api/stats?days=" + days, requester), BAD_REQUEST);
    }

    private void insert(UUID entity, String status, String priority, String category, boolean assigned,
            String created, String due, String resolved) {
        insert(entity, status, priority, category, assigned, created, due, resolved, 1);
    }

    /** The three dates are SQL. */
    private void insert(UUID entity, String status, String priority, String category, boolean assigned,
            String created, String due, String resolved, int copies) {
        jdbc.sql("""
                        INSERT INTO ticket (entity_id, requester_id, assignee_id, status, priority, category,
                                            subject, description, created_at, due_at, resolved_at)
                        SELECT :entity, :requester, CASE WHEN :assigned THEN :requester END, :status, :priority,
                               :category, 'Test', 'Test', %s, %s, %s
                        FROM generate_series(1, :copies)
                        """.formatted(created, due, resolved))
                .param("entity", entity).param("requester", requesterId).param("assigned", assigned)
                .param("status", status).param("priority", priority).param("category", category)
                .param("copies", copies).update();
    }

    private UUID newEntity() {
        return jdbc.sql("INSERT INTO entity (name_fr, name_ar, name_en) VALUES ('Test', 'Test', 'Test') RETURNING id")
                .query(UUID.class).single();
    }

    private void attach(UUID entity) {
        jdbc.sql("UPDATE app_user SET entity_id = :entity WHERE id = :user")
                .param("entity", entity).param("user", requesterId).update();
    }

    private JsonNode stats(String token, int days) {
        return json("/api/stats?days=" + days, token);
    }

    private JsonNode json(String path, String token) {
        return get(path, token).expectStatus().isOk().expectBody(JsonNode.class).returnResult().getResponseBody();
    }

    private static String figures(JsonNode stats) {
        return String.join(", ", List.of("open", "unassigned", "waiting", "overdue", "created", "resolved").stream()
                .map(name -> name + " " + stats.get(name).asInt()).toList());
    }

    private static List<String> counts(JsonNode stats, String name) {
        return stats.get(name).valueStream()
                .map(item -> item.get("key").asString() + " " + item.get("count").asInt()).toList();
    }
}
