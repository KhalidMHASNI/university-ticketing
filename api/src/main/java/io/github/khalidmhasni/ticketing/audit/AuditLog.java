package io.github.khalidmhasni.ticketing.audit;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import org.aopalliance.intercept.MethodInvocation;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import io.github.khalidmhasni.ticketing.user.Person;

@Repository
public class AuditLog {

    private static final int PAGE_SIZE = 50;

    private final JdbcClient jdbc;

    AuditLog(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** One transaction for the change and its entry, so that neither is ever stored without the other. */
    @Transactional(rollbackFor = Throwable.class)
    Object perform(MethodInvocation change, HttpServletRequest request) throws Throwable {
        var result = change.proceed();
        if (!(result instanceof ResponseEntity<?> response && response.getStatusCode().isError())) {
            add(UUID.fromString(request.getUserPrincipal().getName()), request.getMethod(), request.getRequestURI());
        }
        return result;
    }

    public void add(UUID actorId, String method, String path) {
        jdbc.sql("""
                        INSERT INTO audit_log (actor_id, actor_name, method, path)
                        SELECT id, name, :method, :path FROM app_user WHERE id = :actorId
                        """)
                .param("actorId", actorId)
                .param("method", method)
                .param("path", path)
                .update();
    }

    /** Once an hour for each person: an open page asks for its ticket again and again. */
    public void addRead(UUID actorId, String path, long ticketNumber) {
        jdbc.sql("""
                        INSERT INTO audit_log (actor_id, actor_name, method, path, ticket_number)
                        SELECT id, name, 'GET', :path, :ticketNumber FROM app_user
                        WHERE id = :actorId AND NOT EXISTS (
                            SELECT FROM audit_log
                            WHERE ticket_number = :ticketNumber AND actor_id = :actorId AND path = :path
                              AND at > now() - interval '1 hour')
                        """)
                .param("actorId", actorId)
                .param("path", path)
                .param("ticketNumber", ticketNumber)
                .update();
    }

    AuditPage findPage(int page) {
        return findPage("ticket_number IS NULL", Map.of(), page);
    }

    AuditPage findReads(Long ticketNumber, int page) {
        return ticketNumber == null
                ? findPage("ticket_number IS NOT NULL", Map.of(), page)
                : findPage("ticket_number = :ticketNumber", Map.of("ticketNumber", ticketNumber), page);
    }

    private AuditPage findPage(String condition, Map<String, ?> params, int page) {
        var total = jdbc.sql("SELECT count(*) FROM audit_log WHERE " + condition)
                .params(params).query(Long.class).single();
        var items = jdbc.sql("SELECT * FROM audit_log WHERE " + condition + " ORDER BY id DESC LIMIT :limit OFFSET :offset")
                .params(params)
                .param("limit", PAGE_SIZE)
                .param("offset", (long) page * PAGE_SIZE)
                .query((row, rowNumber) -> new AuditPage.Entry(row.getLong("id"),
                        new Person(row.getObject("actor_id", UUID.class), row.getString("actor_name")),
                        row.getString("method"), row.getString("path"), row.getObject("at", OffsetDateTime.class)))
                .list();
        return new AuditPage(items, page, (int) Math.ceilDiv(total, PAGE_SIZE), total);
    }
}
