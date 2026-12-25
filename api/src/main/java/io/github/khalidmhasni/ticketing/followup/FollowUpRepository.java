package io.github.khalidmhasni.ticketing.followup;

import java.sql.Types;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/**
 * Each step is one statement, so that a ticket is marked, told about and written down together or not at all. Replicas
 * may run it at the same time, also while somebody changes a ticket: one that is locked is skipped until the next
 * minute, and one that is already marked no longer matches.
 */
@Repository
class FollowUpRepository {

    /** How many working days there are to object to a closing, today not included. */
    private static final int NOTICE_DAYS = 2;

    private static final String CLOCK = """
            WITH clock AS MATERIALIZED (
                SELECT clock_timestamp() AS now, (now() AT TIME ZONE 'Africa/Casablanca')::date AS today
            ),""";

    /**
     * The tickets for which so many working days have begun since the day of this column.
     * shortcut: looks at 800 days, so nothing happens during a closure that is longer; look further if there is one.
     */
    private static final String WORKING_DAYS_SINCE = """
            (%s AT TIME ZONE 'Africa/Casablanca')::date < (
                SELECT day FROM clock, working_days(today - 800, today) AS day ORDER BY day DESC OFFSET :days - 1 LIMIT 1)""";

    /** Not if the last word since then is the requester's: somebody has to read it first. */
    private static final String NOTHING_TO_READ = """
            (SELECT from_staff FROM ticket_message
             WHERE ticket_number = ticket.number AND NOT internal AND created_at > ticket.resolved_at
             ORDER BY id DESC LIMIT 1) IS NOT FALSE""";

    /** For the requester, unless they have moved to another entity and no longer see the ticket. */
    private static final String NOTIFY = """
            INSERT INTO notification (recipient_id, ticket_number, type)
            SELECT u.id, changed.number, '%s'
            FROM changed JOIN app_user u ON u.id = changed.requester_id
                AND (u.role <> 'REQUESTER' OR u.entity_id = changed.entity_id)""";

    private final JdbcClient jdbc;

    FollowUpRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    FollowUp find() {
        return jdbc.sql("SELECT remind_after_days, close_after_days FROM follow_up").query(FollowUp.class).single();
    }

    /** Without automatic closing, what was announced no longer holds, also if it is switched on again later. */
    @Transactional
    void save(FollowUp followUp) {
        jdbc.sql("UPDATE follow_up SET remind_after_days = :remind, close_after_days = :close")
                .param("remind", followUp.remindAfterDays(), Types.INTEGER)
                .param("close", followUp.closeAfterDays(), Types.INTEGER)
                .update();
        if (followUp.closeAfterDays() == null) {
            jdbc.sql("""
                            UPDATE ticket SET closes_on = NULL WHERE number = ANY (ARRAY(
                                SELECT number FROM ticket WHERE closes_on IS NOT NULL ORDER BY number FOR UPDATE))
                            """).update();
        }
    }

    /** Once for each time that a ticket waits for its requester. */
    void remind(int days) {
        jdbc.sql(CLOCK + """
                        changed AS (
                            UPDATE ticket SET reminded_for = waiting_since
                            WHERE number = ANY (ARRAY(
                                SELECT number FROM ticket
                                WHERE status = 'WAITING' AND reminded_for IS DISTINCT FROM waiting_since AND """
                        + WORKING_DAYS_SINCE.formatted("waiting_since") + """
                                FOR UPDATE SKIP LOCKED))
                            RETURNING number, requester_id, entity_id
                        ),
                        history AS (
                            INSERT INTO ticket_history (ticket_number, type, at)
                            SELECT number, 'REMINDED', clock.now FROM changed, clock
                        )
                        """ + NOTIFY.formatted("REMINDER"))
                .param("days", days)
                .update();
    }

    void announceClosing(int days) {
        jdbc.sql(CLOCK + """
                        changed AS (
                            UPDATE ticket
                            SET closes_on = (SELECT day FROM clock, working_days(today + 1, today + 800) AS day
                                             ORDER BY day OFFSET :notice - 1 LIMIT 1)
                            WHERE number = ANY (ARRAY(
                                SELECT number FROM ticket
                                WHERE status = 'RESOLVED' AND closes_on IS NULL AND """
                        + NOTHING_TO_READ + " AND " + WORKING_DAYS_SINCE.formatted("resolved_at") + """
                                FOR UPDATE SKIP LOCKED))
                            RETURNING number, requester_id, entity_id, closes_on
                        ),
                        history AS (
                            INSERT INTO ticket_history (ticket_number, type, new_value, at)
                            SELECT number, 'CLOSING', closes_on, clock.now FROM changed, clock
                        )
                        """ + NOTIFY.formatted("CLOSING_SOON"))
                .param("days", days - NOTICE_DAYS)
                .param("notice", NOTICE_DAYS)
                .update();
    }

    /** Those whose last day has ended. All at the same moment, like TicketRepository.setStatus. */
    void close() {
        jdbc.sql(CLOCK + """
                        changed AS (
                            UPDATE ticket SET status = 'CLOSED', closes_on = NULL, updated_at = clock.now
                            FROM clock
                            WHERE number = ANY (ARRAY(
                                SELECT number FROM ticket
                                WHERE status = 'RESOLVED' AND closes_on < (SELECT today FROM clock)
                                  AND """ + NOTHING_TO_READ + """
                                FOR UPDATE SKIP LOCKED))
                            RETURNING number
                        )
                        INSERT INTO ticket_history (ticket_number, type, old_value, new_value, at)
                        SELECT number, 'STATUS', 'RESOLVED', 'CLOSED', clock.now FROM changed, clock
                        """)
                .update();
    }
}
