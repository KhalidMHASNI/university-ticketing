package io.github.khalidmhasni.ticketing.ticket;

import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Which tickets, in which order: the query parameters shared by the list and the export. All are optional. */
public record TicketFilter(Status status, UUID entityId, UUID serviceId, @Size(max = 100) String q, Priority priority,
        Category category,
        @Pattern(regexp = "me|none|\\p{XDigit}{8}(-\\p{XDigit}{4}){3}-\\p{XDigit}{12}") String assignee,
        Long mainNumber, Boolean mine, Boolean overdue, Boolean neededBeforeDue,
        @Min(1) @Max(366) Integer neededWithin, Sort sort) {

    public enum Sort {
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

    private static final String PEOPLE = "(SELECT id FROM app_user WHERE search LIKE searchable(:word))";
    private static final String ENTITIES = """
            (SELECT id FROM entity
             WHERE searchable(concat_ws(E'\\n', name_fr, name_ar, name_en)) LIKE searchable(:word))""";

    // An array, not a plain IN: each statement searches all texts once, whatever plan is chosen for the rest.
    // shortcut: a list needs two statements, count and page; search once if words found in thousands of tickets get slow
    private static final String FIRST_WORD = " AND " + """
            t.number = ANY (ARRAY(
                SELECT number FROM ticket WHERE search LIKE searchable(:word)
                UNION ALL
                SELECT ticket_number FROM ticket_message WHERE search LIKE searchable(:word)%s
                UNION ALL
                SELECT number FROM ticket WHERE requester_id IN {people}
                UNION ALL
                SELECT number FROM ticket WHERE entity_id IN {entities}))
            """.replace("{people}", PEOPLE).replace("{entities}", ENTITIES);

    /** Only looked for in the tickets that have the first one. */
    private static final String NEXT_WORD = " AND " + """
            (t.search LIKE searchable(:word) OR t.requester_id IN {people} OR t.entity_id IN {entities}
                OR EXISTS (SELECT FROM ticket_message
                    WHERE ticket_number = t.number AND search LIKE searchable(:word)%s))
            """.replace("{people}", PEOPLE).replace("{entities}", ENTITIES);

    private static final int MAX_WORDS = 8;

    public TicketFilter {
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
            return where + " AND (t.entity_id = :entityId OR t.requester_id = :callerId)" + hasWords(" AND NOT internal");
        }
        return where
                + (entityId == null ? "" : " AND t.entity_id = :entityId")
                + (assignee == null ? "" : assignee.equals("none")
                        ? " AND t.assignee_id IS NULL" : " AND t.assignee_id = :assigneeId")
                + (mainNumber == null ? "" : " AND t.main_number = :mainNumber")
                + hasWords("");
    }

    /** Each word somewhere in the ticket, in any order. */
    private String hasWords(String readable) {
        var sql = new StringBuilder();
        for (int i = 0; i < words().size(); i++) {
            sql.append((i == 0 ? FIRST_WORD : NEXT_WORD).formatted(readable).replace(":word", ":word" + i));
        }
        return sql.toString();
    }

    /** The longest first, as it is found in the fewest tickets. */
    // shortcut: a long sentence is found by its longest words only, each one costs a search of its own
    private List<String> words() {
        return q == null ? List.of() : Arrays.stream(q.split("(?U)\\s+")).distinct()
                .sorted(Comparator.comparingInt(String::length).reversed()).limit(MAX_WORDS).toList();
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
        for (int i = 0; i < words().size(); i++) {
            params.put("word" + i, "%" + words().get(i).replaceAll("[\\\\%_]", "\\\\$0") + "%");
        }
        return params;
    }
}
