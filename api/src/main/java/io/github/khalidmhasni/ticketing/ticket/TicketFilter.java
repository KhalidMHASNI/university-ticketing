package io.github.khalidmhasni.ticketing.ticket;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Which tickets, in which order: the query parameters shared by the list and the export. All are optional. */
record TicketFilter(Status status, UUID entityId, UUID serviceId, @Size(max = 100) String q, Priority priority,
        Category category,
        @Pattern(regexp = "me|none|\\p{XDigit}{8}(-\\p{XDigit}{4}){3}-\\p{XDigit}{12}") String assignee,
        Long mainNumber, Boolean mine, Boolean overdue, Boolean neededBeforeDue,
        @Min(1) @Max(366) Integer neededWithin, Sort sort) {

    enum Sort {
        UPDATED("t.updated_at DESC"),
        CREATED("t.created_at DESC"),
        DUE("t.due_at NULLS LAST"),
        NEEDED("t.needed_on NULLS LAST, t.due_at"),
        PRIORITY("array_position(ARRAY['URGENT', 'HIGH', 'NORMAL', 'LOW'], t.priority), t.updated_at DESC");

        private final String columns;

        Sort(String columns) {
            this.columns = columns;
        }
    }

    /** The statistics and the notifications follow the same rule. */
    static final String OVERDUE = "(t.status IN ('NEW', 'IN_PROGRESS') AND t.due_at < now())";

    /**
     * Without somebody's decision it will not be done before the day for which it is needed. Once that day has passed,
     * a reopening starts a period to which it no longer means anything.
     */
    static final String NEEDED_BEFORE_DUE = """
            (t.status IN ('NEW', 'IN_PROGRESS', 'WAITING')
             AND t.needed_on::timestamp AT TIME ZONE 'Africa/Casablanca' < t.due_at
             AND t.needed_on >= (t.due_from AT TIME ZONE 'Africa/Casablanca')::date)""";

    /** Not done, and needed on one of the next days, of which today is the first. */
    private static final String NEEDED_WITHIN = """
            (t.status IN ('NEW', 'IN_PROGRESS', 'WAITING')
             AND t.needed_on - (now() AT TIME ZONE 'Africa/Casablanca')::date BETWEEN 0 AND :neededWithin - 1)""";

    // An array, not a plain IN: each statement searches the texts once, whatever plan is chosen for the rest.
    // shortcut: a list needs two statements, count and page; search once if words found in thousands of tickets get slow
    private static final String IN_TICKET = " AND " + """
            t.number = ANY (ARRAY(
                SELECT number FROM ticket WHERE search LIKE searchable(:pattern)
                UNION ALL
                SELECT ticket_number FROM ticket_message WHERE search LIKE searchable(:pattern)""";

    TicketFilter {
        // An empty parameter is an empty form field, so no filter.
        q = q == null || q.isBlank() ? null : q.strip();
        assignee = assignee == null || assignee.isEmpty() ? null : assignee;
        sort = sort == null ? Sort.UPDATED : sort;
    }

    /** Only the tickets this caller may see. Made of constants: what the caller sent goes into the parameters. */
    String where(Caller caller) {
        var where = " WHERE true"
                + (status == null ? "" : " AND t.status = :status")
                + (serviceId == null ? "" : " AND t.service_id = :serviceId")
                + (priority == null ? "" : " AND t.priority = :priority")
                + (category == null ? "" : " AND t.category = :category")
                + (Boolean.TRUE.equals(mine) ? " AND t.requester_id = :callerId" : "")
                + (Boolean.TRUE.equals(overdue) ? " AND " + OVERDUE : "")
                + (Boolean.TRUE.equals(neededBeforeDue) ? " AND " + NEEDED_BEFORE_DUE : "")
                + (neededWithin == null ? "" : " AND " + NEEDED_WITHIN);
        if (!caller.isStaff()) {
            return where + " AND t.entity_id = :entityId" + (q == null ? "" : IN_TICKET + " AND NOT internal))");
        }
        return where
                + (entityId == null ? "" : " AND t.entity_id = :entityId")
                + (assignee == null ? "" : assignee.equals("none")
                        ? " AND t.assignee_id IS NULL" : " AND t.assignee_id = :assigneeId")
                + (mainNumber == null ? "" : " AND t.main_number = :mainNumber")
                + (q == null ? "" : IN_TICKET + "))");
    }

    String orderBy() {
        return " ORDER BY " + sort.columns + ", t.number DESC";
    }

    Map<String, Object> params(Caller caller) {
        var params = new HashMap<String, Object>();
        params.put("status", status == null ? null : status.name());
        params.put("serviceId", serviceId);
        params.put("priority", priority == null ? null : priority.name());
        params.put("category", category == null ? null : category.name());
        params.put("mainNumber", mainNumber);
        params.put("neededWithin", neededWithin);
        params.put("callerId", caller.id());
        params.put("entityId", caller.isStaff() ? entityId : caller.entityId());
        params.put("assigneeId", assignee == null || assignee.equals("none") ? null
                : assignee.equals("me") ? caller.id() : UUID.fromString(assignee));
        params.put("pattern", q == null ? null : "%" + q.replaceAll("[\\\\%_]", "\\\\$0") + "%");
        return params;
    }
}
