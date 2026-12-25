package io.github.khalidmhasni.ticketing.ticket;

import java.io.IOException;
import java.io.OutputStreamWriter;
import java.io.UncheckedIOException;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.regex.Pattern;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** The filtered list as a CSV file for spreadsheets. */
@Component
class TicketExport {

    private static final int MAX_ROWS = 10_000;

    /** What Excel expects where French is the regional format, and other spreadsheets recognise. */
    private static final String SEPARATOR = ";";

    /** The start of a cell that would run as a formula, also when the file is cut at another separator than ours. */
    private static final Pattern FORMULA = Pattern.compile("(^|[,;\\t\\r\\n]\"*)(?=[=+\\-@\\t\\r])");

    /** The labels are the names in the API. Times are formatted here because PostgreSQL's time zones are current. */
    private static final String SELECT = """
            SELECT t.number AS "number", t.status AS "status", t.priority AS "priority", t.category AS "category",
                   t.subject AS "subject", e.name_fr AS "entityFr", e.name_ar AS "entityAr", e.name_en AS "entityEn",
                   requester.name AS "requester", assignee.name AS "assignee",
                   to_char(t.created_at AT TIME ZONE 'Africa/Casablanca', 'YYYY-MM-DD HH24:MI') AS "createdAt",
                   to_char(t.updated_at AT TIME ZONE 'Africa/Casablanca', 'YYYY-MM-DD HH24:MI') AS "updatedAt",
                   to_char(t.due_at AT TIME ZONE 'Africa/Casablanca', 'YYYY-MM-DD HH24:MI') AS "dueAt",
                   to_char(t.resolved_at AT TIME ZONE 'Africa/Casablanca', 'YYYY-MM-DD HH24:MI') AS "resolvedAt",
                   service.name_fr AS "serviceFr", service.name_ar AS "serviceAr", service.name_en AS "serviceEn",
                   t.main_number AS "mainNumber", t.needed_on AS "neededOn"
            """ + TicketRepository.FROM_TICKET;

    private final JdbcClient jdbc;

    TicketExport(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // Without a transaction the driver ignores the fetch size and reads all rows into memory.
    // shortcut: a slow download keeps a database connection, read the rows first if the pool runs dry
    @Transactional(readOnly = true)
    void write(Caller caller, TicketFilter filter, HttpServletResponse response) {
        var today = jdbc.sql("SELECT to_char(now() AT TIME ZONE 'Africa/Casablanca', 'YYYY-MM-DD')")
                .query(String.class).single();
        jdbc.sql(SELECT + filter.where(caller) + filter.orderBy() + " LIMIT " + MAX_ROWS)
                .withFetchSize(500)
                .params(filter.params(caller))
                .query(rows -> {
                    // Only now: a query that fails must still be answered with a problem.
                    response.setContentType("text/csv;charset=UTF-8");
                    response.setHeader("Content-Disposition", "attachment; filename=\"tickets-" + today + ".csv\"");
                    try {
                        var out = new OutputStreamWriter(response.getOutputStream(), StandardCharsets.UTF_8);
                        writeRows(rows, out);
                        out.flush();
                    } catch (IOException exception) {
                        throw new UncheckedIOException(exception);
                    }
                    return true; // null is refused
                });
    }

    private static void writeRows(ResultSet rows, Writer out) throws SQLException, IOException {
        var columns = rows.getMetaData().getColumnCount();
        out.write('\uFEFF');
        for (int i = 1; i <= columns; i++) {
            out.write((i == 1 ? "" : SEPARATOR) + rows.getMetaData().getColumnLabel(i));
        }
        out.write("\r\n");
        while (rows.next()) {
            for (int i = 1; i <= columns; i++) {
                out.write((i == 1 ? "" : SEPARATOR) + cell(rows.getString(i)));
            }
            out.write("\r\n");
        }
    }

    private static String cell(String value) {
        return value == null ? "" : "\"" + FORMULA.matcher(value).replaceAll("$1'").replace("\"", "\"\"") + "\"";
    }
}
