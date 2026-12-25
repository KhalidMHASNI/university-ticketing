package io.github.khalidmhasni.ticketing.email;

import java.util.Optional;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Emails are written down in the transaction of the change they are about, and sent later by EmailJob: a mail server
 * can neither delay a request nor make it fail. Without a mail server nothing is written down.
 */
@Repository
public class EmailRepository {

    private final JdbcClient jdbc;
    private final boolean on;

    EmailRepository(JdbcClient jdbc, @Value("${spring.mail.host:}") String mailServer) {
        this.jdbc = jdbc;
        this.on = !mailServer.isBlank();
    }

    /** To those who opened these tickets, except the actor. Call it for WAITING, a question, or RESOLVED. */
    public void addAbout(String status, UUID actorId, Long... ticketNumbers) {
        if (on) {
            jdbc.sql("""
                            INSERT INTO email (recipient_id, type, ticket_number)
                            SELECT requester_id, CASE :status WHEN 'WAITING' THEN 'QUESTION' ELSE 'RESOLVED' END, number
                            FROM ticket WHERE number = ANY (:numbers) AND requester_id <> :actorId
                            """)
                    .param("status", status)
                    .param("numbers", ticketNumbers)
                    .param("actorId", actorId)
                    .update();
        }
    }

    /** To somebody who had no entity and so could not open tickets. Call it before the change. */
    public void addAttached(UUID userId) {
        if (on) {
            jdbc.sql("""
                            INSERT INTO email (recipient_id, type)
                            SELECT id, 'ATTACHED' FROM app_user WHERE id = :userId AND entity_id IS NULL
                            """)
                    .param("userId", userId)
                    .update();
        }
    }

    boolean isOn() {
        return on;
    }

    boolean isAnyDue() {
        return jdbc.sql("SELECT EXISTS (SELECT FROM email WHERE not_before <= now())").query(Boolean.class).single();
    }

    /**
     * Takes one out for good, before it is sent: whatever happens next, no replica finds it a second time.
     * Without an address if it says nothing true any more, if it is too old, or if the person may not use the app.
     */
    Optional<Email> take() {
        return jdbc.sql("""
                        WITH taken AS (
                            DELETE FROM email WHERE id = (
                                SELECT id FROM email WHERE not_before <= now() ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
                            RETURNING *
                        )
                        SELECT taken.recipient_id, taken.type, taken.ticket_number, taken.created_at, u.language,
                               CASE WHEN u.role IS NOT NULL AND taken.created_at > now() - interval '3 days'
                                     AND CASE taken.type
                                         WHEN 'QUESTION' THEN t.status = 'WAITING'
                                         WHEN 'RESOLVED' THEN t.status IN ('RESOLVED', 'CLOSED')
                                         ELSE u.entity_id IS NOT NULL
                                     END THEN u.email END AS address
                        FROM taken JOIN app_user u ON u.id = taken.recipient_id
                        LEFT JOIN ticket t ON t.number = taken.ticket_number
                        """)
                .query(Email.class)
                .optional();
    }

    /** For one that the mail server has refused for now. Each time it waits as long again as it has waited so far. */
    void putBack(Email email) {
        jdbc.sql("""
                        INSERT INTO email (recipient_id, type, ticket_number, created_at, not_before)
                        VALUES (:recipientId, :type, :ticketNumber, :createdAt, now() + (now() - :createdAt) + interval '5 minutes')
                        """)
                .param("recipientId", email.recipientId())
                .param("type", email.type().name())
                .param("ticketNumber", email.ticketNumber())
                .param("createdAt", email.createdAt())
                .update();
    }
}
