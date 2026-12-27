package io.github.khalidmhasni.ticketing.mcp;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import io.modelcontextprotocol.spec.McpSchema.CallToolResult;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpTool.McpAnnotations;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import io.github.khalidmhasni.ticketing.mcp.Compact.Language;
import io.github.khalidmhasni.ticketing.ticket.Category;
import io.github.khalidmhasni.ticketing.ticket.Priority;
import io.github.khalidmhasni.ticketing.ticket.Status;
import io.github.khalidmhasni.ticketing.ticket.TicketFilter;

/**
 * What an assistant can do. Each tool is one call of /api, which decides whether the person may do it. The texts are
 * for the assistant: they say what it cannot find out otherwise.
 */
@Component
@ConditionalOnBooleanProperty("spring.ai.mcp.server.enabled")
class AssistantTools {

    private static final String NUMBER = "Number of the ticket";
    private static final String UPDATED_AT = "The updatedAt that get_ticket or your last change of this ticket returned";
    private static final String LANGUAGE = "Language of the texts: the one the person uses";

    private final ApiClient api;

    AssistantTools(ApiClient api) {
        this.api = api;
    }

    /** What a reply may do to the ticket; the API refuses the other statuses. */
    enum ReplyStatus {
        WAITING, RESOLVED
    }

    @McpTool(name = "who_am_i", description = """
            The person you work for: name, role, entity, and whether you may make changes.""",
            annotations = @McpAnnotations(title = "Who am I",
                    readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    CallToolResult whoAmI() {
        var mayChange = Assistant.hasScope(ApiClient.token(), Assistant.WRITE);
        return api.get("/api/me", Map.of()).show(user -> Compact.person(user, mayChange));
    }

    @McpTool(name = "list_tickets", description = """
            Tickets the person may see, 20 on a page, without their texts. All filters are optional and combined.""",
            annotations = @McpAnnotations(title = "List tickets",
                    readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    CallToolResult listTickets(
            @McpToolParam(required = false, description = "Words that must all be in the ticket, its messages, the "
                    + "requester or the entity, at most 100 characters") String text,
            @McpToolParam(required = false, description = "Only this status") Status status,
            @McpToolParam(required = false, description = "Only this priority") Priority priority,
            @McpToolParam(required = false, description = "Only this category") Category category,
            @McpToolParam(required = false, description = "For agents only: me, none, or an id from list_agents")
            String assignee,
            @McpToolParam(required = false, description = "true: only tickets that the person opened") Boolean mine,
            @McpToolParam(required = false, description = "true: only tickets past their due date") Boolean overdue,
            @McpToolParam(required = false, description = "Only tickets needed within this many days, 1 to 366")
            Integer neededWithinDays,
            @McpToolParam(required = false, description = "UPDATED (default) and CREATED: newest first. DUE and NEEDED: "
                    + "earliest day first. PRIORITY: most urgent first") TicketFilter.Sort sort,
            @McpToolParam(required = false, description = "Page, the first one is 0") Integer page) {
        return api.get("/api/tickets", values("q", text, "status", status, "priority", priority, "category", category,
                "assignee", assignee, "mine", mine, "overdue", overdue, "neededWithin", neededWithinDays, "sort", sort,
                "page", page)).show(Compact::page);
    }

    @McpTool(name = "get_ticket", description = """
            One ticket with its description, messages, history, the names of its files, the statuses it can go to, and \
            the updatedAt that every change needs. Messages with internal=true are notes that the requester never sees.""",
            annotations = @McpAnnotations(title = "Read a ticket",
                    readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    CallToolResult getTicket(@McpToolParam(description = NUMBER) long number) {
        return api.get("/api/tickets/" + number, Map.of()).show(Compact::ticket);
    }

    @McpTool(name = "list_services", description = """
            What a ticket can ask for, with what to write in it.""",
            annotations = @McpAnnotations(title = "List services",
                    readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    CallToolResult listServices(@McpToolParam(description = LANGUAGE) Language language) {
        return api.get("/api/services", Map.of()).show(services -> Compact.services(services, language));
    }

    @McpTool(name = "search_help", description = """
            The help articles that fit best, with their text, and the titles of the others. Look here before you open \
            a ticket. To read one of the others, search for its title.""",
            annotations = @McpAnnotations(title = "Search the help",
                    readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    CallToolResult searchHelp(
            @McpToolParam(description = "Some words, in French, Arabic or English") String words,
            @McpToolParam(description = LANGUAGE) Language language) {
        // shortcut: every article is read for each search, as the API itself does; search there when that gets slow
        return api.get("/api/articles", Map.of()).show(articles -> Compact.articles(articles, words, language));
    }

    @McpTool(name = "list_announcements", description = """
            What everybody is told at the moment, such as outages. ticketNumber: the ticket that the person already has \
            about it.""",
            annotations = @McpAnnotations(title = "List announcements",
                    readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    CallToolResult listAnnouncements(@McpToolParam(description = LANGUAGE) Language language) {
        return api.get("/api/announcements", Map.of())
                .show(announcements -> Compact.announcements(announcements, language));
    }

    @McpTool(name = "get_statistics", description = """
            Numbers about the tickets of one period and the one before: of all entities for agents, of their own entity \
            for requesters.""",
            annotations = @McpAnnotations(title = "Statistics",
                    readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    CallToolResult getStatistics(
            @McpToolParam(required = false, description = "The last days, 7 to 365, by default 30") Integer days,
            @McpToolParam(required = false, description = "Instead of days, a calendar month such as 2026-03") String month) {
        return api.get("/api/stats", values("days", days, "month", month)).show(Compact::statistics);
    }

    @McpTool(name = "list_agents", description = """
            For agents only: the people a ticket can be assigned to, with their ids.""",
            annotations = @McpAnnotations(title = "List agents",
                    readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    CallToolResult listAgents() {
        return api.get("/api/agents", Map.of()).show(Compact::agents);
    }

    @McpTool(name = "list_reply_templates", description = """
            For agents only: ready-made replies, to adapt before they are sent.""",
            annotations = @McpAnnotations(title = "List ready-made replies",
                    readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    CallToolResult listReplyTemplates() {
        return api.get("/api/templates", Map.of()).show(Compact::templates);
    }

    @McpTool(name = "create_ticket", description = """
            For requesters only: opens a ticket for the person's entity. Everybody in that entity can read it. The same \
            words again on the same day open no second ticket: the answer is the first one, whatever became of it, with \
            alreadyExisted=true. If it is about something new, say what is different.""",
            annotations = @McpAnnotations(title = "Open a ticket",
                    destructiveHint = false, idempotentHint = true, openWorldHint = false))
    CallToolResult createTicket(
            @McpToolParam(description = "In a few words, at most 150 characters") String subject,
            @McpToolParam(description = "What happens, where and since when, at most 5000 characters. No passwords")
            String description,
            @McpToolParam(description = "The one of the service, if there is one") Category category,
            @McpToolParam(description = "NORMAL unless the person says otherwise") Priority priority,
            @McpToolParam(required = false, description = "Id from list_services") String serviceId,
            @McpToolParam(required = false, description = "The day for which it is needed, such as 2026-03-31")
            String neededOn) {
        var newest = api.get("/api/tickets", values("mine", true, "sort", TicketFilter.Sort.CREATED));
        if (newest.error() != null) {
            return newest.show(Compact::page);
        }
        // Numbers only go up, so a ticket that is not above the ones of before is one of them.
        var last = newest.body().path("items").valueStream().mapToLong(ticket -> ticket.path("number").asLong()).max().orElse(0);
        // The same words on the same day are the same ticket: an assistant tries again when an answer gets lost.
        return api.send(HttpMethod.POST, "/api/tickets", values("subject", subject, "description", description,
                "category", category, "priority", priority, "serviceId", serviceId, "neededOn", neededOn,
                "requestId", requestId(LocalDate.now(ZoneOffset.UTC), category, priority, serviceId, neededOn, subject,
                        description))).show(ticket -> Compact.created(ticket, last));
    }

    @McpTool(name = "reply_to_ticket", description = """
            Sends a message that the requester, their entity and the agents read. The first reply of an agent also takes \
            the ticket, and the reply of a requester ends the waiting.""",
            annotations = @McpAnnotations(title = "Reply",
                    destructiveHint = false, idempotentHint = true, openWorldHint = false))
    CallToolResult replyToTicket(
            @McpToolParam(description = NUMBER) long number,
            @McpToolParam(description = UPDATED_AT) String updatedAt,
            @McpToolParam(description = "The message, at most 5000 characters") String text,
            @McpToolParam(required = false, description = "For agents only, with the reply: WAITING for an answer of the "
                    + "requester, or RESOLVED") ReplyStatus status) {
        return addMessage(number, updatedAt, text, false, status);
    }

    @McpTool(name = "add_internal_note", description = """
            For agents only: a note for the other agents. The requester never sees it.""",
            annotations = @McpAnnotations(title = "Add an internal note",
                    destructiveHint = false, idempotentHint = true, openWorldHint = false))
    CallToolResult addInternalNote(
            @McpToolParam(description = NUMBER) long number,
            @McpToolParam(description = UPDATED_AT) String updatedAt,
            @McpToolParam(description = "The note, at most 5000 characters") String text) {
        return addMessage(number, updatedAt, text, true, null);
    }

    @McpTool(name = "change_ticket_status", description = """
            Moves a ticket to one of the allowedStatuses that get_ticket returned. The requester is told. RESOLVED and \
            CLOSED also apply to the tickets linked to it.""",
            annotations = @McpAnnotations(title = "Change the status",
                    destructiveHint = true, idempotentHint = true, openWorldHint = false))
    CallToolResult changeTicketStatus(
            @McpToolParam(description = NUMBER) long number,
            @McpToolParam(description = UPDATED_AT) String updatedAt,
            @McpToolParam(description = "One of the allowedStatuses") Status status) {
        return change(HttpMethod.PUT, number, "status", updatedAt, values("status", status));
    }

    @McpTool(name = "assign_ticket", description = """
            For agents only: makes somebody responsible for a ticket.""",
            annotations = @McpAnnotations(title = "Assign a ticket",
                    destructiveHint = true, idempotentHint = true, openWorldHint = false))
    CallToolResult assignTicket(
            @McpToolParam(description = NUMBER) long number,
            @McpToolParam(description = UPDATED_AT) String updatedAt,
            @McpToolParam(description = "me, none, or an id from list_agents") String assignee) {
        var id = switch (assignee) {
            case "me" -> ApiClient.token().getSubject();
            case "none" -> null;
            default -> assignee;
        };
        return change(HttpMethod.PUT, number, "assignee", updatedAt, values("assigneeId", id));
    }

    @McpTool(name = "classify_ticket", description = """
            For agents only: sets category and priority. The priority decides the due date.""",
            annotations = @McpAnnotations(title = "Classify a ticket",
                    destructiveHint = true, idempotentHint = true, openWorldHint = false))
    CallToolResult classifyTicket(
            @McpToolParam(description = NUMBER) long number,
            @McpToolParam(description = UPDATED_AT) String updatedAt,
            @McpToolParam(description = "The new category, or the one it has") Category category,
            @McpToolParam(description = "The new priority, or the one it has") Priority priority) {
        return change(HttpMethod.PUT, number, "classification", updatedAt,
                values("category", category, "priority", priority));
    }

    private CallToolResult addMessage(long number, String updatedAt, String text, boolean internal, ReplyStatus status) {
        return change(HttpMethod.POST, number, "messages", updatedAt, values("body", text, "internal", internal,
                "status", status, "requestId", requestId(number, updatedAt, internal, status, text)));
    }

    /** The version alone would not do: it stays the same when somebody writes, and a reply can change everything. */
    private CallToolResult change(HttpMethod method, long number, String part, String updatedAt, Map<String, Object> body) {
        var path = "/api/tickets/" + number;
        var ticket = api.get(path, Map.of());
        if (ticket.error() != null) {
            return ticket.show(Compact::ticket);
        }
        if (!Compact.updatedAt(ticket.body()).equals(updatedAt)) {
            return ApiClient.error("""
                    409 Conflict: nothing was done, because somebody wrote or changed something in this ticket since you \
                    read it. That can be you, if the answer to your last change got lost. Read the ticket again: is your \
                    change there already, and does it still make sense?""").show(Compact::ticket);
        }
        // shortcut: a message that arrives between the reading above and the change goes unnoticed, for some
        // milliseconds; let the API compare updatedAt under its lock when that happens
        body.put("version", ticket.body().path("version").asInt());
        return api.send(method, path + "/" + part, body).show(Compact::changed);
    }

    /** The same for the same content: the API then does it once, however often it is asked. */
    private static UUID requestId(Object... content) {
        // As JSON, in which no two contents look the same
        return UUID.nameUUIDFromBytes(JsonMapper.shared().writeValueAsBytes(content));
    }

    /** Names and values in turn; the values may be null. */
    private static Map<String, Object> values(Object... namesAndValues) {
        var values = new LinkedHashMap<String, Object>();
        for (int i = 0; i < namesAndValues.length; i += 2) {
            values.put((String) namesAndValues[i], namesAndValues[i + 1]);
        }
        return values;
    }
}
