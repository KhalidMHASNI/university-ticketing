package io.github.khalidmhasni.ticketing.stats;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import io.github.khalidmhasni.ticketing.entity.Entity;
import io.github.khalidmhasni.ticketing.service.ServiceSummary;
import io.github.khalidmhasni.ticketing.service.ServiceSummary.Icon;
import io.github.khalidmhasni.ticketing.stats.Stats.Day;
import io.github.khalidmhasni.ticketing.stats.Stats.EntityCount;
import io.github.khalidmhasni.ticketing.stats.Stats.ServiceCount;
import io.github.khalidmhasni.ticketing.ticket.Category;
import io.github.khalidmhasni.ticketing.ticket.Priority;
import io.github.khalidmhasni.ticketing.ticket.Status;

/** Days are worked out by PostgreSQL: the time zone data of a Java runtime may be too old for Morocco. */
@Repository
class StatsRepository {

    /** The last days including today, or the calendar month that begins on this day. */
    record Period(int days, LocalDate month) {
    }

    /**
     * From the midnight "start" to the midnight "stop"; the one before runs from "before" to "start". The last day is
     * today at most, so a month that has not begun has no days.
     */
    private static final String PERIOD = """
            WITH clock AS (
                SELECT (now() AT TIME ZONE 'Africa/Casablanca')::date AS today
            ), days AS (
                SELECT today, COALESCE(:month, today - (:days - 1)) AS first,
                       COALESCE((:month + interval '1 month')::date, today + 1) AS next,
                       COALESCE((:month - interval '1 month')::date, today - (2 * :days - 1)) AS previous
                FROM clock
            ), period AS (
                SELECT first, least(next - 1, today) AS last, previous,
                       first::timestamp AT TIME ZONE 'Africa/Casablanca' AS start,
                       next::timestamp AT TIME ZONE 'Africa/Casablanca' AS stop,
                       previous::timestamp AT TIME ZONE 'Africa/Casablanca' AS before
                FROM days
            )
            """.replace(":month", "CAST(:month AS date)");

    private static final String CREATED = "t.created_at >= start AND t.created_at < stop";
    private static final String CREATED_BEFORE = "t.created_at >= before AND t.created_at < start";
    private static final String RESOLVED = "t.resolved_at >= start AND t.resolved_at < stop";
    private static final String RESOLVED_BEFORE = "t.resolved_at >= before AND t.resolved_at < start";
    private static final String HOURS = "extract(epoch FROM t.resolved_at - t.created_at) / 3600";
    private static final String IN_TIME = "100.0 * (t.resolved_at <= t.due_at)::int";

    /** The figures of a requester are those of their entity; without one, null, they have no tickets. */
    record Scope(boolean all, UUID entityId) {
    }

    private static final String IN_SCOPE = "(:all OR t.entity_id = :entityId)";

    private final JdbcClient jdbc;

    StatsRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private JdbcClient.StatementSpec sql(String sql, Scope scope, Period period) {
        return jdbc.sql(PERIOD + sql)
                .param("all", scope.all())
                .param("entityId", scope.entityId())
                .param("days", period.days())
                .param("month", period.month());
    }

    List<Group> findGroups(Scope scope, Period period) {
        return sql("""
                        SELECT t.status, t.priority, t.category,
                               count(*) AS total,
                               count(*) FILTER (WHERE t.assignee_id IS NULL) AS unassigned,
                               count(*) FILTER (WHERE t.status IN ('NEW', 'IN_PROGRESS') AND t.due_at < now())
                                   AS overdue,
                               count(*) FILTER (WHERE %s) AS created,
                               count(*) FILTER (WHERE %s) AS created_before
                        FROM ticket t CROSS JOIN period
                        WHERE %s
                        GROUP BY t.status, t.priority, t.category
                        """.formatted(CREATED, CREATED_BEFORE, IN_SCOPE), scope, period)
                .query(Group.class)
                .list();
    }

    Results findResults(Scope scope, Period period) {
        return sql("""
                        SELECT previous, first - 1 AS previous_last,
                               count(*) FILTER (WHERE %1$s) AS resolved,
                               (avg(%3$s) FILTER (WHERE %1$s))::float8 AS hours,
                               (avg(%4$s) FILTER (WHERE %1$s))::float8 AS in_time,
                               count(*) FILTER (WHERE %2$s) AS resolved_before,
                               (avg(%3$s) FILTER (WHERE %2$s))::float8 AS hours_before,
                               (avg(%4$s) FILTER (WHERE %2$s))::float8 AS in_time_before
                        FROM period LEFT JOIN ticket t ON t.resolved_at >= before AND %5$s
                        GROUP BY previous, first
                        """.formatted(RESOLVED, RESOLVED_BEFORE, HOURS, IN_TIME, IN_SCOPE), scope, period)
                .query(Results.class)
                .single();
    }

    List<Day> findDays(Scope scope, Period period) {
        return sql("""
                        SELECT day::date AS date, COALESCE(c.count, 0) AS created, COALESCE(r.count, 0) AS resolved
                        FROM period CROSS JOIN generate_series(first::timestamp, last::timestamp, '1 day') AS day
                        LEFT JOIN (
                            SELECT (t.created_at AT TIME ZONE 'Africa/Casablanca')::date AS date, count(*)
                            FROM ticket t CROSS JOIN period WHERE %s AND %3$s GROUP BY 1
                        ) AS c ON c.date = day::date
                        LEFT JOIN (
                            SELECT (t.resolved_at AT TIME ZONE 'Africa/Casablanca')::date AS date, count(*)
                            FROM ticket t CROSS JOIN period WHERE %s AND %3$s GROUP BY 1
                        ) AS r ON r.date = day::date
                        ORDER BY date
                        """.formatted(CREATED, RESOLVED, IN_SCOPE), scope, period)
                .query(Day.class)
                .list();
    }

    /** Of the ratings given in the period; null if there are none. */
    Ratings findRatings(Scope scope, Period period) {
        return sql("""
                        SELECT (avg(r.score) FILTER (WHERE r.at >= start))::float8 AS average,
                               (avg(r.score) FILTER (WHERE r.at < start))::float8 AS average_before
                        FROM ticket_rating r JOIN ticket t ON t.number = r.ticket_number CROSS JOIN period
                        WHERE r.at >= before AND r.at < stop AND %s
                        """.formatted(IN_SCOPE), scope, period)
                .query(Ratings.class)
                .single();
    }

    /** Those with tickets in the period or the one before, the busiest first. */
    List<ServiceCount> findServices(Scope scope, Period period) {
        return sql("""
                        SELECT s.id, s.name_fr, s.name_ar, s.name_en, s.icon, c.*
                        FROM (
                            SELECT t.service_id,
                                   count(*) FILTER (WHERE %1$s) AS created,
                                   count(*) FILTER (WHERE %2$s) AS created_before,
                                   count(*) FILTER (WHERE %3$s) AS resolved,
                                   (avg(%4$s) FILTER (WHERE %3$s))::float8 AS in_time
                            FROM ticket t CROSS JOIN period
                            WHERE (t.created_at >= before OR t.resolved_at >= start) AND %5$s
                            GROUP BY t.service_id
                        ) AS c LEFT JOIN service s ON s.id = c.service_id
                        WHERE c.created + c.created_before + c.resolved > 0
                        ORDER BY c.created DESC, s.position NULLS LAST, s.id
                        """.formatted(CREATED, CREATED_BEFORE, RESOLVED, IN_TIME, IN_SCOPE), scope, period)
                .query((row, rowNumber) -> {
                    var id = row.getObject("id", UUID.class);
                    return new ServiceCount(id == null ? null : new ServiceSummary(id, row.getString("name_fr"),
                            row.getString("name_ar"), row.getString("name_en"), Icon.valueOf(row.getString("icon"))),
                            row.getLong("created"), row.getLong("created_before"), row.getLong("resolved"),
                            row.getObject("in_time", Double.class));
                })
                .list();
    }

    /** The ten entities that opened the most tickets. */
    List<EntityCount> findEntities(Scope scope, Period period) {
        return sql("""
                        SELECT e.*, c.count, c.before
                        FROM (
                            SELECT t.entity_id, count(*) FILTER (WHERE %1$s) AS count,
                                   count(*) FILTER (WHERE %2$s) AS before
                            FROM ticket t CROSS JOIN period
                            WHERE t.created_at >= before AND %3$s GROUP BY t.entity_id
                        ) AS c JOIN entity e ON e.id = c.entity_id
                        WHERE c.count > 0
                        ORDER BY c.count DESC, e.name_fr, e.id LIMIT 10
                        """.formatted(CREATED, CREATED_BEFORE, IN_SCOPE), scope, period)
                .query((row, rowNumber) -> new EntityCount(new Entity(row.getObject("id", UUID.class),
                        row.getString("name_fr"), row.getString("name_ar"), row.getString("name_en")),
                        row.getLong("count"), row.getLong("before")))
                .list();
    }

    /** At most one row per combination of the three; the counts of the answer are sums of these. */
    record Group(Status status, Priority priority, Category category, long total, long unassigned, long overdue,
            long created, long createdBefore) {
    }

    /** What was resolved in the period and in the one before, whose first and last day come with it. */
    record Results(LocalDate previous, LocalDate previousLast, long resolved, Double hours, Double inTime,
            long resolvedBefore, Double hoursBefore, Double inTimeBefore) {
    }

    record Ratings(Double average, Double averageBefore) {
    }
}
