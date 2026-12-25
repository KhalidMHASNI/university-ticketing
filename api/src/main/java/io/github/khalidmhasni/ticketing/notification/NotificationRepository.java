package io.github.khalidmhasni.ticketing.notification;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import io.github.khalidmhasni.ticketing.user.Person;

@Repository
public class NotificationRepository {

    /** The recipient's entity and role may have changed since the notification was written. */
    private static final String VISIBLE = """
             AND (:staff OR n.type <> 'INTERNAL_NOTE' AND EXISTS (
                 SELECT FROM ticket JOIN app_user ON app_user.id = n.recipient_id
                 WHERE ticket.number = n.ticket_number
                   AND (ticket.entity_id = app_user.entity_id OR ticket.requester_id = app_user.id)))
            """;

    private final JdbcClient jdbc;

    NotificationRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Tells everyone concerned, except the actor. Call it after the change, in the same transaction.
     * If the status of other tickets changed along with this one: one notification per person, about this ticket if it concerns them.
     */
    public void add(Notification.Type type, long ticketNumber, UUID actorId, Long... alongWithIt) {
        var recipients = switch (type) {
            case NEW_TICKET -> "u.role <> 'REQUESTER'";
            case OPENED_FOR_YOU -> "u.id = t.requester_id";
            case ASSIGNED, INTERNAL_NOTE -> "u.id = t.assignee_id";
            // What a requester does on a ticket that no agent has would go unseen, so all of the unit is told.
            case REPLY, STATUS -> """
                    (u.id IN (t.requester_id, t.assignee_id)
                     OR u.role <> 'REQUESTER'
                        AND (SELECT role FROM app_user WHERE id = :actorId::uuid) = 'REQUESTER'
                        AND NOT EXISTS (SELECT FROM app_user WHERE id = t.assignee_id AND role <> 'REQUESTER'))""";
            case OVERDUE, REMINDER, CLOSING_SOON -> throw new IllegalArgumentException("Written by the jobs");
        };
        jdbc.sql("""
                        INSERT INTO notification (recipient_id, ticket_number, type, actor_id)
                        SELECT DISTINCT ON (u.id) u.id, t.number,
                               CASE WHEN t.number = :ticketNumber THEN :type ELSE 'STATUS' END, :actorId::uuid
                        FROM ticket t JOIN app_user u ON %s
                        WHERE (t.number = :ticketNumber OR t.number = ANY (:alongWithIt)) AND u.id <> :actorId
                          AND (u.role <> 'REQUESTER' OR (u.entity_id = t.entity_id OR u.id = t.requester_id) AND :type <> 'INTERNAL_NOTE')
                        ORDER BY u.id, t.number <> :ticketNumber, t.number
                        """.formatted(recipients))
                .param("type", type.name())
                .param("ticketNumber", ticketNumber)
                .param("alongWithIt", alongWithIt)
                .param("actorId", actorId)
                .update();
    }

    /**
     * One statement, so that a due date is marked and announced together or not at all. Replicas may run it at the
     * same time: a ticket locked by one is skipped by the others, and one already marked no longer matches.
     * An assignee who is no longer an agent counts as none, or nobody would be told.
     */
    void addOverdue() {
        jdbc.sql("""
                        WITH due AS (
                            UPDATE ticket SET overdue_notified_for = due_at
                            WHERE number = ANY (ARRAY(
                                SELECT number FROM ticket
                                WHERE due_at < now() AND status IN ('NEW', 'IN_PROGRESS')
                                  AND overdue_notified_for IS DISTINCT FROM due_at
                                FOR UPDATE SKIP LOCKED))
                            RETURNING number, assignee_id
                        )
                        INSERT INTO notification (recipient_id, ticket_number, type)
                        SELECT u.id, due.number, 'OVERDUE'
                        FROM due
                        LEFT JOIN app_user assignee ON assignee.id = due.assignee_id AND assignee.role <> 'REQUESTER'
                        JOIN app_user u ON u.role <> 'REQUESTER' AND u.id = coalesce(assignee.id, u.id)
                        """)
                .update();
    }

    /** Returns how many were deleted, at most the limit. */
    int deleteOld(int limit) {
        return jdbc.sql("""
                        DELETE FROM notification WHERE id = ANY (ARRAY(
                            SELECT id FROM notification
                            WHERE read AND at < now() - interval '90 days'
                               OR NOT read AND at < now() - interval '180 days'
                            LIMIT :limit FOR UPDATE SKIP LOCKED))
                        """)
                .param("limit", limit)
                .update();
    }

    List<Notification> findLatest(UUID recipientId, boolean staff) {
        return jdbc.sql("""
                        SELECT n.public_id, n.type, n.ticket_number, t.subject, n.actor_id, actor.name AS actor_name,
                               n.at, n.read
                        FROM notification n
                        JOIN ticket t ON t.number = n.ticket_number
                        LEFT JOIN app_user actor ON actor.id = n.actor_id
                        WHERE n.recipient_id = :recipientId
                        """ + VISIBLE + "ORDER BY n.id DESC LIMIT 50")
                .param("recipientId", recipientId)
                .param("staff", staff)
                .query(NotificationRepository::toNotification)
                .list();
    }

    int countUnread(UUID recipientId, boolean staff) {
        return jdbc.sql("SELECT count(*) FROM notification n WHERE n.recipient_id = :recipientId AND NOT n.read"
                        + VISIBLE)
                .param("recipientId", recipientId)
                .param("staff", staff)
                .query(Integer.class)
                .single();
    }

    /** All of them if ids is null. Locked in order, so that two requests cannot block each other. */
    void markRead(UUID recipientId, boolean staff, List<Long> ids) {
        jdbc.sql("UPDATE notification SET read = true WHERE id IN (SELECT n.id FROM notification n"
                        + " WHERE n.recipient_id = :recipientId AND NOT n.read" + VISIBLE
                        + (ids == null ? "" : "AND n.public_id = ANY (:ids) ") + "ORDER BY n.id FOR UPDATE)")
                .param("recipientId", recipientId)
                .param("staff", staff)
                .param("ids", ids == null ? null : ids.toArray(Long[]::new))
                .update();
    }

    private static Notification toNotification(ResultSet row, int rowNumber) throws SQLException {
        var actorId = row.getObject("actor_id", UUID.class);
        return new Notification(row.getLong("public_id"), Notification.Type.valueOf(row.getString("type")),
                row.getLong("ticket_number"), row.getString("subject"),
                actorId == null ? null : new Person(actorId, row.getString("actor_name")),
                row.getObject("at", OffsetDateTime.class), row.getBoolean("read"));
    }
}
