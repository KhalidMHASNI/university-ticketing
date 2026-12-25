package io.github.khalidmhasni.ticketing.ticket;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

import io.github.khalidmhasni.ticketing.entity.Entity;
import io.github.khalidmhasni.ticketing.service.Point;
import io.github.khalidmhasni.ticketing.service.ServiceSummary;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewMessage;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewRating;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewTicket;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail.HistoryEntry;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail.LinkedTicket;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail.Message;
import io.github.khalidmhasni.ticketing.ticket.WorkloadController.Load;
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
                   t.due_at, t.resolved_at, t.needed_on, """ + TicketFilter.NEEDED_BEFORE_DUE + """
                    AS needed_before_due, """ + TicketFilter.OVERDUE + """
                    AS overdue,
                   t.entity_id, e.name_fr, e.name_ar, e.name_en,
                   t.requester_id, requester.name AS requester_name,
                   t.assignee_id, assignee.name AS assignee_name,
                   t.service_id, service.name_fr AS service_name_fr, service.name_ar AS service_name_ar,
                   service.name_en AS service_name_en, service.icon AS service_icon,
                   t.main_number IS NOT NULL OR EXISTS (SELECT FROM ticket WHERE main_number = t.number) AS wider_problem,
                   ARRAY(SELECT new_value FROM ticket_history
                         WHERE ticket_number = t.number AND type IN ('CREATED', 'STATUS') ORDER BY id) AS journey_statuses,
                   ARRAY(SELECT at FROM ticket_history
                         WHERE ticket_number = t.number AND type IN ('CREATED', 'STATUS') ORDER BY id) AS journey_times
            """ + FROM_TICKET;

    private final JdbcClient jdbc;
    private final JsonMapper json;

    TicketRepository(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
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

    /** The latest first, 20 at most. */
    List<Ticket> findOpenOf(UUID requesterId) {
        return jdbc.sql(SELECT_TICKET + """
                        WHERE t.requester_id = :requesterId AND t.status IN ('NEW', 'IN_PROGRESS', 'WAITING')
                        ORDER BY t.number DESC LIMIT 20
                        """)
                .param("requesterId", requesterId)
                .query(TicketRepository::toTicket)
                .list();
    }

    String findDescription(long number) {
        return jdbc.sql("SELECT description FROM ticket WHERE number = :number")
                .param("number", number)
                .query(String.class)
                .single();
    }

    /** The last day to reopen it before it is closed by itself. Empty unless that was announced. */
    Optional<LocalDate> findClosingDay(long number) {
        return jdbc.sql("SELECT closes_on FROM ticket WHERE number = :number AND closes_on IS NOT NULL")
                .param("number", number)
                .query(LocalDate.class)
                .optional();
    }

    void cancelClosing(long number) {
        jdbc.sql("UPDATE ticket SET closes_on = NULL WHERE number = :number").param("number", number).update();
    }

    /** Numbered among those returned: gaps in the real ids would tell requesters about internal notes. */
    List<Message> findMessages(long number, boolean includeInternal) {
        return jdbc.sql("""
                        SELECT row_number() OVER (ORDER BY m.id) AS id,
                               m.author_id, u.name AS author_name, m.from_staff, m.body, m.points, m.internal, m.created_at
                        FROM ticket_message m JOIN app_user u ON u.id = m.author_id
                        WHERE m.ticket_number = :number AND (:includeInternal OR NOT m.internal)
                        ORDER BY m.id
                        """)
                .param("number", number)
                .param("includeInternal", includeInternal)
                .query((row, rowNumber) -> new Message(row.getLong("id"), toPerson(row, "author"),
                        row.getBoolean("from_staff"), row.getString("body"),
                        List.of(json.readValue(row.getString("points"), Point[].class)), row.getBoolean("internal"),
                        toTime(row, "created_at")))
                .list();
    }

    /** Numbered like the messages: between two tickets resolved together, the real ids would tell how many others were. */
    List<HistoryEntry> findHistory(long number, boolean includeInternal) {
        return jdbc.sql("""
                        SELECT row_number() OVER (ORDER BY id) AS id, actor_id, actor_name, type, old_value, new_value, at
                        FROM ticket_history
                        WHERE ticket_number = :number AND (:includeInternal
                              OR type NOT IN ('LINKED', 'UNLINKED', 'INTERNAL_FILE_DELETED'))
                        ORDER BY ticket_history.id
                        """)
                .param("number", number)
                .param("includeInternal", includeInternal)
                .query((row, rowNumber) -> new HistoryEntry(row.getLong("id"), toPerson(row, "actor"),
                        HistoryEntry.Type.valueOf(row.getString("type")), row.getString("old_value"),
                        row.getString("new_value"), toTime(row, "at")))
                .list();
    }

    /**
     * Opens the ticket for the requester's entity; empty if they have none, or if this request already opened one.
     * The same request at the same moment waits here for the first one to end. To be followed by updateDueDate.
     */
    Optional<Long> create(UUID requesterId, NewTicket ticket) {
        return jdbc.sql("""
                        INSERT INTO ticket (entity_id, requester_id, request_id, service_id, category, priority, subject,
                                            description, needed_on, due_at, due_hours)
                        SELECT entity_id, id, :requestId, :serviceId, :category, :priority, :subject, :description, :neededOn, now(),
                               (SELECT hours FROM sla WHERE priority = :priority)
                        FROM app_user WHERE id = :requesterId AND entity_id IS NOT NULL
                        ON CONFLICT (requester_id, request_id) DO NOTHING
                        RETURNING number
                        """)
                .param("requesterId", requesterId)
                .param("requestId", ticket.requestId())
                .param("serviceId", ticket.serviceId())
                .param("category", ticket.category().name())
                .param("priority", ticket.priority().name())
                .param("subject", ticket.subject())
                .param("description", ticket.description())
                .param("neededOn", ticket.neededOn())
                .query(Long.class)
                .optional();
    }

    Optional<Long> findOpened(UUID requesterId, UUID requestId) {
        return jdbc.sql("SELECT number FROM ticket WHERE requester_id = :requesterId AND request_id = :requestId")
                .param("requesterId", requesterId)
                .param("requestId", requestId)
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

    /**
     * Held until the end of the transaction. In the order of the numbers, so that two requests cannot block each other.
     * NO KEY: PostgreSQL locks the main ticket of a linked one by itself, in no order, and must not have to wait for it.
     */
    void lock(Long... numbers) {
        jdbc.sql("SELECT number FROM ticket WHERE number = ANY (:numbers) ORDER BY number FOR NO KEY UPDATE")
                .param("numbers", numbers)
                .query(Long.class)
                .list();
    }

    /**
     * Until the end of the transaction no ticket is linked to this one, so that all linked ones can be found before they
     * are locked. To be called first, before keepCalendar.
     */
    void keepLinks(long mainNumber) {
        jdbc.sql("SELECT pg_advisory_xact_lock(:mainNumber)")
                .param("mainNumber", mainNumber)
                .query((row, rowNumber) -> true)
                .single();
    }

    List<LinkedTicket> findLinked(long mainNumber) {
        return linkedTickets("t.main_number = :number", mainNumber).list();
    }

    Optional<LinkedTicket> findMain(long number) {
        return linkedTickets("t.number = (SELECT main_number FROM ticket WHERE number = :number)", number).optional();
    }

    private JdbcClient.MappedQuerySpec<LinkedTicket> linkedTickets(String condition, long number) {
        return jdbc.sql("""
                        SELECT t.number, t.subject, t.status, t.entity_id, e.name_fr, e.name_ar, e.name_en
                        FROM ticket t JOIN entity e ON e.id = t.entity_id
                        WHERE %s ORDER BY t.number
                        """.formatted(condition))
                .param("number", number)
                .query((row, rowNumber) -> new LinkedTicket(row.getLong("number"), row.getString("subject"),
                        Status.valueOf(row.getString("status")), toEntity(row)));
    }

    /** Why these tickets cannot be linked to the main one, which is one of them. Empty if they all can. */
    List<Refusal> findRefusals(long mainNumber, Long... numbers) {
        return jdbc.sql("""
                        SELECT * FROM (
                            SELECT asked.number, CASE
                                WHEN t.number IS NULL THEN 'UNKNOWN'
                                WHEN t.main_number = :mainNumber THEN NULL
                                WHEN t.status IN ('RESOLVED', 'CLOSED') THEN 'NOT_OPEN'
                                WHEN t.main_number <> :mainNumber OR t.number = :mainNumber AND t.main_number IS NOT NULL
                                    THEN 'LINKED_ELSEWHERE'
                                WHEN t.number <> :mainNumber AND EXISTS (SELECT FROM ticket WHERE main_number = t.number)
                                    THEN 'HAS_LINKED_TICKETS'
                                END AS reason
                            FROM unnest(:numbers) AS asked (number) LEFT JOIN ticket t ON t.number = asked.number
                        ) AS checked
                        WHERE reason IS NOT NULL ORDER BY number
                        """)
                .param("mainNumber", mainNumber)
                .param("numbers", numbers)
                .query(Refusal.class)
                .list();
    }

    /** Those already linked stay as they are. */
    void link(long mainNumber, UUID actorId, Long... numbers) {
        jdbc.sql("""
                        WITH linked AS (
                            UPDATE ticket SET main_number = :mainNumber
                            WHERE number = ANY (:numbers) AND main_number IS NULL RETURNING number
                        )
                        INSERT INTO ticket_history (ticket_number, actor_id, actor_name, type, new_value)
                        SELECT linked.number, u.id, u.name, 'LINKED', :mainNumber::text
                        FROM linked, app_user u WHERE u.id = :actorId
                        """)
                .param("mainNumber", mainNumber)
                .param("actorId", actorId)
                .param("numbers", numbers)
                .update();
    }

    /** The first ticket of the caller about an announced problem, also once it is closed. */
    Optional<Long> findReported(Caller caller, UUID announcementId, long mainNumber) {
        return jdbc.sql("""
                        SELECT number FROM ticket WHERE requester_id = :callerId
                            AND (announcement_id = :announcementId OR main_number = :mainNumber OR number = :mainNumber)
                        ORDER BY number LIMIT 1
                        """)
                .param("callerId", caller.id())
                .param("announcementId", announcementId)
                .param("mainNumber", mainNumber)
                .query(Long.class)
                .optional();
    }

    void setAnnouncement(long number, UUID announcementId) {
        jdbc.sql("UPDATE ticket SET announcement_id = :announcementId WHERE number = :number")
                .param("number", number)
                .param("announcementId", announcementId)
                .update();
    }

    /** Does nothing if the ticket has no main ticket. */
    void unlink(long number, UUID actorId) {
        jdbc.sql("""
                        WITH unlinked AS (
                            UPDATE ticket SET main_number = NULL
                            WHERE number = :number AND main_number IS NOT NULL RETURNING old.main_number
                        )
                        INSERT INTO ticket_history (ticket_number, actor_id, actor_name, type, old_value)
                        SELECT :number, u.id, u.name, 'UNLINKED', unlinked.main_number::text
                        FROM unlinked, app_user u WHERE u.id = :actorId
                        """)
                .param("number", number)
                .param("actorId", actorId)
                .update();
    }

    /** The linked tickets that go along when their main ticket is resolved or closed. */
    Long[] findFollowers(long mainNumber, Status status) {
        return jdbc.sql("SELECT number FROM ticket WHERE main_number = :mainNumber AND status = ANY (:from)")
                .param("mainNumber", mainNumber)
                .param("from", status == Status.CLOSED ? new String[] {"RESOLVED"}
                        : new String[] {"NEW", "IN_PROGRESS", "WAITING"})
                .query(Long.class)
                .list()
                .toArray(Long[]::new);
    }

    /**
     * With its history. All tickets at the same moment, because small differences would tell how many there are.
     * The version is raised by a trigger, see V6.
     */
    void setStatus(Status status, UUID actorId, Long... numbers) {
        jdbc.sql("""
                        WITH clock AS MATERIALIZED (SELECT clock_timestamp() AS now),
                        history AS (
                            INSERT INTO ticket_history (ticket_number, actor_id, actor_name, type, old_value, new_value, at)
                            SELECT t.number, u.id, u.name, 'STATUS', t.status, :status, clock.now
                            FROM ticket t, app_user u, clock WHERE t.number = ANY (:numbers) AND u.id = :actorId
                        )
                        UPDATE ticket
                        SET status = :status, updated_at = clock.now,
                            closes_on = NULL,
                            waiting_since = CASE :status WHEN 'WAITING' THEN clock.now END,
                            resolved_at = CASE :status WHEN 'RESOLVED' THEN clock.now WHEN 'CLOSED' THEN resolved_at END
                        FROM clock
                        WHERE number = ANY (:numbers)
                        """)
                .param("numbers", numbers)
                .param("actorId", actorId)
                .param("status", status.name())
                .update();
    }

    /**
     * To be called before the status changes. Returns those that were waiting: they need a new due date.
     * They were not overdue meanwhile, so that is announced again.
     */
    List<Long> addWaitingTime(Long... numbers) {
        return jdbc.sql("""
                        WITH clock AS MATERIALIZED (SELECT clock_timestamp() AS now)
                        UPDATE ticket
                        SET waits = waits + tstzmultirange(tstzrange(waiting_since, greatest(waiting_since, clock.now))),
                            overdue_notified_for = NULL
                        FROM clock
                        WHERE number = ANY (:numbers) AND waiting_since IS NOT NULL
                        RETURNING number
                        """)
                .param("numbers", numbers)
                .query(Long.class)
                .list();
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

    /** Today or later, within a year. Asked of the database: the time zones of a Java runtime may be too old for Morocco. */
    boolean canBeNeededOn(LocalDate day) {
        return jdbc.sql("""
                        SELECT :day BETWEEN today AND today + interval '1 year'
                        FROM (SELECT (now() AT TIME ZONE 'Africa/Casablanca')::date AS today) AS clock
                        """)
                .param("day", day)
                .query(Boolean.class)
                .single();
    }

    /** Overdue now or, for one that waits, when it began to wait. */
    boolean isLate(long number) {
        return jdbc.sql("""
                        SELECT due_at < CASE status WHEN 'WAITING' THEN waiting_since ELSE now() END
                        FROM ticket WHERE number = :number
                        """)
                .param("number", number)
                .query(Boolean.class)
                .single();
    }

    /** To be followed by updateDueDate. */
    void setNeededOn(long number, LocalDate day) {
        jdbc.sql("UPDATE ticket SET needed_on = :day::date, updated_at = clock_timestamp() WHERE number = :number")
                .param("number", number)
                .param("day", day)
                .update();
    }

    /** Not resolved. One that nobody has and that will be resolved with its main ticket is no work of its own. */
    private static final String TO_DEAL_WITH = """
            (t.status IN ('NEW', 'IN_PROGRESS', 'WAITING') AND (t.assignee_id IS NOT NULL OR NOT EXISTS (
                SELECT FROM ticket main
                WHERE main.number = t.main_number AND main.status IN ('NEW', 'IN_PROGRESS', 'WAITING'))))
            """;

    /** Every agent, whoever else still has tickets to deal with, and nobody, who comes first. */
    List<Load> findWorkload() {
        return jdbc.sql("""
                        SELECT u.id AS person_id, u.name AS person_name, coalesce(u.role IN ('AGENT', 'ADMIN'), false) AS agent,
                               count(*) FILTER (WHERE t.status IN ('NEW', 'IN_PROGRESS')) AS open,
                               count(*) FILTER (WHERE t.status = 'WAITING') AS waiting,
                               count(*) FILTER (WHERE %s) AS late
                        FROM (SELECT * FROM ticket t WHERE %s) t
                        FULL JOIN (SELECT id, name, role FROM app_user) u ON u.id = t.assignee_id
                        WHERE t.number IS NOT NULL OR u.role IN ('AGENT', 'ADMIN')
                        GROUP BY u.id, u.name, u.role
                        ORDER BY u.id IS NOT NULL, u.name, u.id
                        """.formatted(TicketFilter.OVERDUE, TO_DEAL_WITH))
                .query((row, rowNumber) -> new Load(toPerson(row, "person"), row.getBoolean("agent"),
                        row.getInt("open"), row.getInt("waiting"), row.getInt("late")))
                .list();
    }

    /** The assignee may be null: those of nobody. */
    List<Ticket> findUnresolved(UUID assigneeId, int limit) {
        return jdbc.sql(SELECT_TICKET + " WHERE " + TO_DEAL_WITH + """
                        AND t.assignee_id IS NOT DISTINCT FROM :assigneeId::uuid
                        ORDER BY t.due_at NULLS LAST, t.number LIMIT :limit
                        """)
                .param("assigneeId", assigneeId)
                .param("limit", limit)
                .query(TicketRepository::toTicket)
                .list();
    }

    /** With its history. Returns those that moved: not the ones that are resolved or that somebody else has by now. */
    List<Long> move(UUID from, UUID to, UUID actorId, Long... numbers) {
        return jdbc.sql("""
                        WITH moved AS (
                            UPDATE ticket SET assignee_id = :to::uuid, updated_at = clock_timestamp()
                            WHERE number = ANY (:numbers) AND status IN ('NEW', 'IN_PROGRESS', 'WAITING')
                              AND assignee_id IS NOT DISTINCT FROM :from::uuid
                            RETURNING number
                        ), history AS (
                            INSERT INTO ticket_history (ticket_number, actor_id, actor_name, type, old_value, new_value)
                            SELECT moved.number, u.id, u.name, 'ASSIGNEE',
                                   (SELECT name FROM app_user WHERE id = :from::uuid),
                                   (SELECT name FROM app_user WHERE id = :to::uuid)
                            FROM moved, app_user u WHERE u.id = :actorId
                        )
                        SELECT number FROM moved ORDER BY number
                        """)
                .param("from", from)
                .param("to", to)
                .param("actorId", actorId)
                .param("numbers", numbers)
                .query(Long.class)
                .list();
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

    /** To be asked while the ticket is locked: the same request at the same moment waits there. Never for null. */
    boolean isWritten(long number, UUID authorId, UUID requestId) {
        return jdbc.sql("""
                        SELECT EXISTS (SELECT FROM ticket_message
                            WHERE ticket_number = :number AND author_id = :authorId AND request_id = :requestId::uuid)
                        """)
                .param("number", number)
                .param("authorId", authorId)
                .param("requestId", requestId)
                .query(Boolean.class)
                .single();
    }

    void addMessage(long number, Caller author, NewMessage message, List<Point> points) {
        jdbc.sql("""
                        INSERT INTO ticket_message (ticket_number, author_id, request_id, from_staff, body, points, internal)
                        VALUES (:number, :authorId, :requestId, :fromStaff, :body, :points::jsonb, :internal)
                        """)
                .param("number", number)
                .param("authorId", author.id())
                .param("requestId", message.requestId())
                .param("fromStaff", author.isStaff())
                .param("body", message.body())
                .param("points", json.writeValueAsString(points))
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
        return new Ticket(row.getLong("number"), row.getInt("version"), toEntity(row), toService(row),
                Category.valueOf(row.getString("category")), Priority.valueOf(row.getString("priority")),
                Status.valueOf(row.getString("status")),
                row.getString("subject"), toPerson(row, "requester"), toPerson(row, "assignee"),
                toTime(row, "created_at"), toTime(row, "updated_at"),
                toTime(row, "due_at"), row.getObject("needed_on", LocalDate.class), row.getBoolean("needed_before_due"),
                row.getBoolean("overdue"), toTime(row, "resolved_at"),
                row.getBoolean("wider_problem"), toJourney(row));
    }

    private static List<Ticket.Step> toJourney(ResultSet row) throws SQLException {
        var statuses = (String[]) row.getArray("journey_statuses").getArray();
        var times = (Timestamp[]) row.getArray("journey_times").getArray();
        return IntStream.range(0, statuses.length)
                .mapToObj(i -> new Ticket.Step(Status.valueOf(statuses[i]), times[i].toInstant().atOffset(ZoneOffset.UTC)))
                .toList();
    }

    private static Entity toEntity(ResultSet row) throws SQLException {
        return new Entity(row.getObject("entity_id", UUID.class),
                row.getString("name_fr"), row.getString("name_ar"), row.getString("name_en"));
    }

    /** A ticket that prevents others from being linked. */
    record Refusal(long number, Reason reason) {

        enum Reason {
            UNKNOWN, SAME_TICKET, NOT_OPEN, LINKED_ELSEWHERE, HAS_LINKED_TICKETS
        }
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
