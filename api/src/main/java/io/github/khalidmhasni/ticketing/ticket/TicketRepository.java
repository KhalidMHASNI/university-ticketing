package io.github.khalidmhasni.ticketing.ticket;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import io.github.khalidmhasni.ticketing.entity.Entity;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewMessage;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewTicket;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail.HistoryEntry;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail.Message;
import io.github.khalidmhasni.ticketing.user.Person;

@Repository
class TicketRepository {

    private static final String SELECT_TICKET = """
            SELECT t.number, t.category, t.priority, t.status, t.subject, t.created_at, t.updated_at,
                   t.due_at, t.resolved_at, t.status IN ('NEW', 'IN_PROGRESS') AND t.due_at < now() AS overdue,
                   t.entity_id, e.name_fr, e.name_ar, e.name_en,
                   t.requester_id, requester.name AS requester_name,
                   t.assignee_id, assignee.name AS assignee_name
            FROM ticket t
            JOIN entity e ON e.id = t.entity_id
            JOIN app_user requester ON requester.id = t.requester_id
            LEFT JOIN app_user assignee ON assignee.id = t.assignee_id
            """;

    private final JdbcClient jdbc;

    TicketRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Status and entity are optional filters. */
    List<Ticket> findPage(Status status, UUID entityId, int limit, long offset) {
        var order = " ORDER BY t.updated_at DESC, t.number DESC LIMIT :limit OFFSET :offset";
        return filtered(SELECT_TICKET, status, entityId, order)
                .param("limit", limit)
                .param("offset", offset)
                .query(TicketRepository::toTicket)
                .list();
    }

    long count(Status status, UUID entityId) {
        return filtered("SELECT count(*) FROM ticket t", status, entityId, "").query(Long.class).single();
    }

    private JdbcClient.StatementSpec filtered(String select, Status status, UUID entityId, String end) {
        var where = " WHERE true"
                + (status == null ? "" : " AND t.status = :status")
                + (entityId == null ? "" : " AND t.entity_id = :entityId");
        return jdbc.sql(select + where + end)
                .param("status", status == null ? null : status.name())
                .param("entityId", entityId);
    }

    Optional<Ticket> find(long number) {
        return jdbc.sql(SELECT_TICKET + "WHERE t.number = :number")
                .param("number", number)
                .query(TicketRepository::toTicket)
                .optional();
    }

    String findDescription(long number) {
        return jdbc.sql("SELECT description FROM ticket WHERE number = :number")
                .param("number", number)
                .query(String.class)
                .single();
    }

    /** Numbered among those returned: gaps in the real ids would tell requesters about internal notes. */
    List<Message> findMessages(long number, boolean includeInternal) {
        return jdbc.sql("""
                        SELECT row_number() OVER (ORDER BY m.id) AS id,
                               m.author_id, u.name AS author_name, m.body, m.internal, m.created_at
                        FROM ticket_message m JOIN app_user u ON u.id = m.author_id
                        WHERE m.ticket_number = :number AND (:includeInternal OR NOT m.internal)
                        ORDER BY m.id
                        """)
                .param("number", number)
                .param("includeInternal", includeInternal)
                .query((row, rowNumber) -> new Message(row.getLong("id"), toPerson(row, "author"),
                        row.getString("body"), row.getBoolean("internal"), toTime(row, "created_at")))
                .list();
    }

    List<HistoryEntry> findHistory(long number) {
        return jdbc.sql("SELECT * FROM ticket_history WHERE ticket_number = :number ORDER BY id")
                .param("number", number)
                .query((row, rowNumber) -> new HistoryEntry(row.getLong("id"), toPerson(row, "actor"),
                        HistoryEntry.Type.valueOf(row.getString("type")), row.getString("old_value"),
                        row.getString("new_value"), toTime(row, "at")))
                .list();
    }

    /** Opens the ticket for the requester's entity; empty if they have none. */
    Optional<Long> create(UUID requesterId, NewTicket ticket) {
        return jdbc.sql("""
                        INSERT INTO ticket (entity_id, requester_id, category, priority, subject, description, due_at)
                        SELECT entity_id, id, :category, :priority, :subject, :description,
                               now() + (SELECT make_interval(hours => hours) FROM sla WHERE priority = :priority)
                        FROM app_user WHERE id = :requesterId AND entity_id IS NOT NULL
                        RETURNING number
                        """)
                .param("requesterId", requesterId)
                .param("category", ticket.category().name())
                .param("priority", ticket.priority().name())
                .param("subject", ticket.subject())
                .param("description", ticket.description())
                .query(Long.class)
                .optional();
    }

    /** Held until the end of the transaction. */
    void lock(long number) {
        jdbc.sql("SELECT number FROM ticket WHERE number = :number FOR UPDATE")
                .param("number", number)
                .query(Long.class)
                .optional();
    }

    void setStatus(long number, Status status) {
        jdbc.sql("""
                        UPDATE ticket
                        SET status = :status, updated_at = clock.now,
                            waiting_since = CASE :status WHEN 'WAITING' THEN clock.now END,
                            resolved_at = CASE :status WHEN 'RESOLVED' THEN clock.now WHEN 'CLOSED' THEN resolved_at END
                        FROM (SELECT clock_timestamp() AS now) AS clock
                        WHERE number = :number
                        """)
                .param("number", number)
                .param("status", status.name())
                .update();
    }

    /** To be called before the status changes. In seconds, because a day is not always 24 hours for PostgreSQL. */
    void addWaitingTime(long number) {
        jdbc.sql("""
                        UPDATE ticket SET due_from = due_from + waited, due_at = due_at + waited
                        FROM (
                            SELECT make_interval(secs => extract(epoch FROM clock_timestamp() - waiting_since)) AS waited
                            FROM ticket WHERE number = :number AND waiting_since IS NOT NULL
                        ) AS pause
                        WHERE number = :number
                        """)
                .param("number", number)
                .update();
    }

    void restartPeriod(long number) {
        jdbc.sql("""
                        UPDATE ticket t SET due_from = clock.now, due_at = clock.now + make_interval(hours => sla.hours)
                        FROM (SELECT clock_timestamp() AS now) AS clock, sla
                        WHERE t.number = :number AND sla.priority = t.priority
                        """)
                .param("number", number)
                .update();
    }

    /** Only a new priority changes the due date. */
    void setClassification(long number, Category category, Priority priority) {
        jdbc.sql("""
                        UPDATE ticket t
                        SET category = :category, priority = :priority, updated_at = clock_timestamp(),
                            due_at = CASE WHEN t.priority = :priority THEN t.due_at
                                          ELSE t.due_from + make_interval(hours => sla.hours) END
                        FROM sla
                        WHERE t.number = :number AND sla.priority = :priority
                        """)
                .param("number", number)
                .param("category", category.name())
                .param("priority", priority.name())
                .update();
    }

    void setAssignee(long number, UUID assigneeId) {
        jdbc.sql("UPDATE ticket SET assignee_id = :assigneeId, updated_at = clock_timestamp() WHERE number = :number")
                .param("number", number)
                .param("assigneeId", assigneeId)
                .update();
    }

    void touch(long number) {
        jdbc.sql("UPDATE ticket SET updated_at = clock_timestamp() WHERE number = :number")
                .param("number", number)
                .update();
    }

    void addMessage(long number, UUID authorId, NewMessage message) {
        jdbc.sql("""
                        INSERT INTO ticket_message (ticket_number, author_id, body, internal)
                        VALUES (:number, :authorId, :body, :internal)
                        """)
                .param("number", number)
                .param("authorId", authorId)
                .param("body", message.body())
                .param("internal", message.internal())
                .update();
    }

    void addHistory(long number, UUID actorId, HistoryEntry.Type type, String from, String to) {
        jdbc.sql("""
                        INSERT INTO ticket_history (ticket_number, actor_id, actor_name, type, old_value, new_value)
                        SELECT :number, id, name, :type, :from, :to FROM app_user WHERE id = :actorId
                        """)
                .param("number", number)
                .param("actorId", actorId)
                .param("type", type.name())
                .param("from", from)
                .param("to", to)
                .update();
    }

    private static Ticket toTicket(ResultSet row, int rowNumber) throws SQLException {
        var entity = new Entity(row.getObject("entity_id", UUID.class),
                row.getString("name_fr"), row.getString("name_ar"), row.getString("name_en"));
        return new Ticket(row.getLong("number"), entity, Category.valueOf(row.getString("category")),
                Priority.valueOf(row.getString("priority")), Status.valueOf(row.getString("status")),
                row.getString("subject"), toPerson(row, "requester"), toPerson(row, "assignee"),
                toTime(row, "created_at"), toTime(row, "updated_at"),
                toTime(row, "due_at"), row.getBoolean("overdue"), toTime(row, "resolved_at"));
    }

    /** Reads the columns [prefix]_id and [prefix]_name. */
    private static Person toPerson(ResultSet row, String prefix) throws SQLException {
        var id = row.getObject(prefix + "_id", UUID.class);
        return id == null ? null : new Person(id, row.getString(prefix + "_name"));
    }

    private static OffsetDateTime toTime(ResultSet row, String column) throws SQLException {
        return row.getObject(column, OffsetDateTime.class);
    }
}
