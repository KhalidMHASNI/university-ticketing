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
import io.github.khalidmhasni.ticketing.service.ServiceSummary;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewMessage;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewRating;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewTicket;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail.HistoryEntry;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail.Message;
import io.github.khalidmhasni.ticketing.user.Person;

@Repository
class TicketRepository {

    static final String FROM_TICKET = """
            FROM ticket t
            JOIN entity e ON e.id = t.entity_id
            JOIN app_user requester ON requester.id = t.requester_id
            LEFT JOIN app_user assignee ON assignee.id = t.assignee_id
            LEFT JOIN service ON service.id = t.service_id
            """;

    private static final String SELECT_TICKET = """
            SELECT t.number, t.version, t.category, t.priority, t.status, t.subject, t.created_at, t.updated_at,
                   t.due_at, t.resolved_at, """ + TicketFilter.OVERDUE + """
                    AS overdue,
                   t.entity_id, e.name_fr, e.name_ar, e.name_en,
                   t.requester_id, requester.name AS requester_name,
                   t.assignee_id, assignee.name AS assignee_name,
                   t.service_id, service.name_fr AS service_name_fr, service.name_ar AS service_name_ar,
                   service.name_en AS service_name_en, service.icon AS service_icon
            """ + FROM_TICKET;

    private final JdbcClient jdbc;

    TicketRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<Ticket> findPage(Caller caller, TicketFilter filter, int limit, long offset) {
        return jdbc.sql(SELECT_TICKET + filter.where(caller) + filter.orderBy() + " LIMIT :limit OFFSET :offset")
                .params(filter.params(caller))
                .param("limit", limit)
                .param("offset", offset)
                .query(TicketRepository::toTicket)
                .list();
    }

    long count(Caller caller, TicketFilter filter) {
        return jdbc.sql("SELECT count(*) FROM ticket t" + filter.where(caller))
                .params(filter.params(caller))
                .query(Long.class)
                .single();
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

    /** Opens the ticket for the requester's entity; empty if they have none. To be followed by updateDueDate. */
    Optional<Long> create(UUID requesterId, NewTicket ticket) {
        return jdbc.sql("""
                        INSERT INTO ticket (entity_id, requester_id, service_id, category, priority, subject, description,
                                            due_at, due_hours)
                        SELECT entity_id, id, :serviceId, :category, :priority, :subject, :description, now(),
                               (SELECT hours FROM sla WHERE priority = :priority)
                        FROM app_user WHERE id = :requesterId AND entity_id IS NOT NULL
                        RETURNING number
                        """)
                .param("requesterId", requesterId)
                .param("serviceId", ticket.serviceId())
                .param("category", ticket.category().name())
                .param("priority", ticket.priority().name())
                .param("subject", ticket.subject())
                .param("description", ticket.description())
                .query(Long.class)
                .optional();
    }

    /**
     * The calendar stays as it is until the end of the transaction. Before the lock of the ticket, never after:
     * an administrator who changes the calendar holds it and waits for the tickets.
     */
    void keepCalendar() {
        jdbc.sql("LOCK TABLE calendar IN SHARE MODE").update();
    }

    void updateDueDate(long number) {
        jdbc.sql("SELECT set_due_dates(:number)").param("number", number).query((row, rowNumber) -> true).single();
    }

    /** Held until the end of the transaction. */
    void lock(long number) {
        jdbc.sql("SELECT number FROM ticket WHERE number = :number FOR UPDATE")
                .param("number", number)
                .query(Long.class)
                .optional();
    }

    // The version is raised by a trigger, see V6.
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

    /** To be called before the status changes. The ticket was not overdue meanwhile, so that is announced again. */
    void addWaitingTime(long number) {
        jdbc.sql("""
                        UPDATE ticket
                        SET waits = waits + tstzmultirange(tstzrange(waiting_since, greatest(waiting_since, clock_timestamp()))),
                            overdue_notified_for = NULL
                        WHERE number = :number AND waiting_since IS NOT NULL
                        """)
                .param("number", number)
                .update();
    }

    void restartPeriod(long number) {
        jdbc.sql("""
                        UPDATE ticket t SET due_from = clock_timestamp(), waits = '{}', due_hours = sla.hours
                        FROM sla
                        WHERE t.number = :number AND sla.priority = t.priority
                        """)
                .param("number", number)
                .update();
    }

    void setClassification(long number, Category category, Priority priority) {
        jdbc.sql("""
                        UPDATE ticket t
                        SET category = :category, priority = :priority, updated_at = clock_timestamp(),
                            due_hours = CASE WHEN t.priority = :priority THEN t.due_hours ELSE sla.hours END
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

    Optional<Rating> findRating(long number) {
        return jdbc.sql("SELECT * FROM ticket_rating WHERE ticket_number = :number")
                .param("number", number)
                .query((row, rowNumber) -> new Rating(
                        row.getInt("score"), row.getString("comment"), toTime(row, "at")))
                .optional();
    }

    void setRating(long number, NewRating rating) {
        jdbc.sql("""
                        INSERT INTO ticket_rating (ticket_number, score, comment) VALUES (:number, :score, :comment)
                        ON CONFLICT (ticket_number) DO UPDATE
                        SET score = excluded.score, comment = excluded.comment, at = excluded.at
                        """)
                .param("number", number)
                .param("score", rating.score())
                .param("comment", rating.comment())
                .update();
    }

    private static Ticket toTicket(ResultSet row, int rowNumber) throws SQLException {
        var entity = new Entity(row.getObject("entity_id", UUID.class),
                row.getString("name_fr"), row.getString("name_ar"), row.getString("name_en"));
        return new Ticket(row.getLong("number"), row.getInt("version"), entity, toService(row),
                Category.valueOf(row.getString("category")), Priority.valueOf(row.getString("priority")),
                Status.valueOf(row.getString("status")),
                row.getString("subject"), toPerson(row, "requester"), toPerson(row, "assignee"),
                toTime(row, "created_at"), toTime(row, "updated_at"),
                toTime(row, "due_at"), row.getBoolean("overdue"), toTime(row, "resolved_at"));
    }

    private static ServiceSummary toService(ResultSet row) throws SQLException {
        var id = row.getObject("service_id", UUID.class);
        return id == null ? null : new ServiceSummary(id, row.getString("service_name_fr"),
                row.getString("service_name_ar"), row.getString("service_name_en"),
                ServiceSummary.Icon.valueOf(row.getString("service_icon")));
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
