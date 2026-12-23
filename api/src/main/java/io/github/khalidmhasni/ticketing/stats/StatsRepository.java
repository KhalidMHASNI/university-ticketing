package io.github.khalidmhasni.ticketing.stats;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import io.github.khalidmhasni.ticketing.entity.Entity;
import io.github.khalidmhasni.ticketing.stats.Stats.Day;
import io.github.khalidmhasni.ticketing.stats.Stats.EntityCount;
import io.github.khalidmhasni.ticketing.ticket.Category;
import io.github.khalidmhasni.ticketing.ticket.Priority;
import io.github.khalidmhasni.ticketing.ticket.Status;

/** Days are worked out by PostgreSQL: the time zone data of a Java runtime may be too old for Morocco. */
@Repository
class StatsRepository {

    /** The last days including today; start is the midnight that begins the first one. */
    private static final String PERIOD = """
            WITH period AS (
                SELECT today, (today - (:days - 1))::timestamp AT TIME ZONE 'Africa/Casablanca' AS start
                FROM (SELECT (now() AT TIME ZONE 'Africa/Casablanca')::date AS today) AS clock
            )
            """;

    private static final String ALL = "true";
    private static final String ONE_ENTITY = "t.entity_id = :entityId";

    private final JdbcClient jdbc;

    StatsRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<Group> findGroups(int days) {
        return groups(ALL, days).query(Group.class).list();
    }

    List<Group> findGroups(UUID entityId, int days) {
        return groups(ONE_ENTITY, days).param("entityId", entityId).query(Group.class).list();
    }

    List<Day> findDays(int days) {
        return days(ALL, days).query(Day.class).list();
    }

    List<Day> findDays(UUID entityId, int days) {
        return days(ONE_ENTITY, days).param("entityId", entityId).query(Day.class).list();
    }

    private JdbcClient.StatementSpec groups(String scope, int days) {
        return jdbc.sql(PERIOD + """
                        SELECT t.status, t.priority, t.category,
                               count(*) AS total,
                               count(*) FILTER (WHERE t.assignee_id IS NULL) AS unassigned,
                               count(*) FILTER (WHERE t.status IN ('NEW', 'IN_PROGRESS') AND t.due_at < now())
                                   AS overdue,
                               count(*) FILTER (WHERE t.created_at >= start) AS created,
                               count(*) FILTER (WHERE t.resolved_at >= start) AS resolved,
                               count(*) FILTER (WHERE t.resolved_at >= start AND t.resolved_at <= t.due_at)
                                   AS resolved_in_time,
                               COALESCE(sum(extract(epoch FROM t.resolved_at - t.created_at) / 3600)
                                   FILTER (WHERE t.resolved_at >= start), 0) AS resolution_hours
                        FROM ticket t CROSS JOIN period
                        WHERE %s
                        GROUP BY t.status, t.priority, t.category
                        """.formatted(scope))
                .param("days", days);
    }

    private JdbcClient.StatementSpec days(String scope, int days) {
        return jdbc.sql(PERIOD + """
                        SELECT today - ago AS date, COALESCE(c.count, 0) AS created, COALESCE(r.count, 0) AS resolved
                        FROM period CROSS JOIN generate_series(0, :days - 1) AS ago
                        LEFT JOIN (
                            SELECT (t.created_at AT TIME ZONE 'Africa/Casablanca')::date AS date, count(*)
                            FROM ticket t CROSS JOIN period WHERE t.created_at >= start AND %1$s GROUP BY 1
                        ) AS c ON c.date = today - ago
                        LEFT JOIN (
                            SELECT (t.resolved_at AT TIME ZONE 'Africa/Casablanca')::date AS date, count(*)
                            FROM ticket t CROSS JOIN period WHERE t.resolved_at >= start AND %1$s GROUP BY 1
                        ) AS r ON r.date = today - ago
                        ORDER BY date
                        """.formatted(scope))
                .param("days", days);
    }

    /** Of the ratings given in the period; null if there are none. */
    Double findAverageRating(int days) {
        return averageRating(ALL, days).query(Double.class).optional().orElse(null);
    }

    Double findAverageRating(UUID entityId, int days) {
        return averageRating(ONE_ENTITY, days).param("entityId", entityId).query(Double.class).optional().orElse(null);
    }

    private JdbcClient.StatementSpec averageRating(String scope, int days) {
        return jdbc.sql(PERIOD + """
                        SELECT avg(r.score)::float8
                        FROM ticket_rating r JOIN ticket t ON t.number = r.ticket_number CROSS JOIN period
                        WHERE r.at >= start AND %s
                        """.formatted(scope))
                .param("days", days);
    }

    /** The ten entities that opened the most tickets. */
    List<EntityCount> findEntities(int days) {
        return jdbc.sql(PERIOD + """
                        SELECT e.*, c.count
                        FROM (
                            SELECT t.entity_id, count(*) FROM ticket t CROSS JOIN period
                            WHERE t.created_at >= start GROUP BY t.entity_id
                        ) AS c JOIN entity e ON e.id = c.entity_id
                        ORDER BY c.count DESC, e.name_fr, e.id LIMIT 10
                        """)
                .param("days", days)
                .query((row, rowNumber) -> new EntityCount(new Entity(row.getObject("id", UUID.class),
                        row.getString("name_fr"), row.getString("name_ar"), row.getString("name_en")),
                        row.getLong("count")))
                .list();
    }

    /** At most one row per combination of the three; the figures of the answer are sums of these. */
    record Group(Status status, Priority priority, Category category, long total, long unassigned, long overdue,
            long created, long resolved, long resolvedInTime, double resolutionHours) {
    }
}
