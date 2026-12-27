package io.github.khalidmhasni.ticketing.mcp;

import java.text.Normalizer;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.stream.Stream;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeFactory;
import tools.jackson.databind.node.ObjectNode;

/** What an assistant needs of the answers of the API: it pays for every word. What is empty or false is left out. */
final class Compact {

    /** Characters of the longest lists. Assistants cut off what is much longer. */
    private static final int LONG = 30_000;
    private static final int SHORT = 5_000;

    private static final int ARTICLES_WITH_TEXT = 3;

    private Compact() {
    }

    /** What people wrote for everybody exists in three languages; one is enough. */
    enum Language {
        FR, AR, EN;

        JsonNode of(JsonNode node, String field) {
            return node.path(field + name().charAt(0) + name().substring(1).toLowerCase(Locale.ROOT));
        }
    }

    static JsonNode person(JsonNode user, boolean mayChange) {
        var person = pick(user, "name");
        person.put("role", user.path("role").asString().equals("REQUESTER") ? "REQUESTER" : "AGENT");
        put(person, "entity", Language.FR.of(user.path("entity"), "name"));
        return person.put("mayMakeChanges", mayChange);
    }

    static JsonNode page(JsonNode page) {
        var result = pick(page, "page", "totalPages", "totalItems");
        putAll(result, "tickets", page.path("items").valueStream().map(Compact::summary).toList(), LONG, false);
        return result;
    }

    /** The newest moment of all that this person can see: updatedAt of the API leaves out notes, links and ratings. */
    static String updatedAt(JsonNode detail) {
        return Stream.of(Stream.of(detail.path("updatedAt"), detail.path("rating").path("at")),
                        detail.path("messages").valueStream().map(message -> message.path("createdAt")),
                        detail.path("attachments").valueStream().map(file -> file.path("createdAt")),
                        detail.path("history").valueStream().map(entry -> entry.path("at")))
                .flatMap(moments -> moments)
                .filter(JsonNode::isString)
                .map(moment -> OffsetDateTime.parse(moment.asString()).toInstant())
                .max(Comparator.naturalOrder()).orElseThrow().toString();
    }

    /** The API gives the older ticket for the same request without saying so. */
    static JsonNode created(JsonNode detail, long lastNumberBefore) {
        var ticket = changed(detail);
        return ticket.path("number").asLong() > lastNumberBefore ? ticket : ticket.put("alreadyExisted", true);
    }

    /** Without what was written: the answer to a change, which the assistant has just asked for. */
    static ObjectNode changed(JsonNode detail) {
        var ticket = summary(detail);
        ticket.put("updatedAt", updatedAt(detail));
        put(ticket, "allowedStatuses", detail.path("allowedStatuses"));
        put(ticket, "closesOn", detail.path("closesOn"));
        return ticket;
    }

    static JsonNode ticket(JsonNode detail) {
        var ticket = changed(detail);
        put(ticket, "description", detail.path("description"));
        // shortcut: of a very long conversation only the newest part, add a page parameter when somebody misses the rest
        putAll(ticket, "messages", detail.path("messages").valueStream().map(message -> {
            var result = pick(message, "createdAt", "fromStaff", "internal", "body");
            put(result, "author", message.path("author").path("name"));
            putAll(result, "asksFor", message.path("points").valueStream()
                    .map(point -> Language.FR.of(point, "text")).toList(), SHORT, false);
            return result.toString().length() > LONG ? cut(result) : result;
        }).toList(), LONG, true);
        putAll(ticket, "history", detail.path("history").valueStream().map(entry -> {
            var result = pick(entry, "at", "type", "from", "to");
            put(result, "actor", entry.path("actor").path("name"));
            return result;
        }).toList(), SHORT, true);
        putAll(ticket, "attachments", detail.path("attachments").valueStream().map(file -> {
            var result = pick(file, "fileName", "internal", "createdAt");
            put(result, "author", file.path("author").path("name"));
            return result;
        }).toList(), SHORT, true);
        if (detail.hasNonNull("rating")) {
            ticket.set("rating", pick(detail.path("rating"), "score", "comment", "at"));
        }
        if (detail.hasNonNull("mainTicket")) {
            ticket.set("mainTicket", pick(detail.path("mainTicket"), "number", "status", "subject"));
        }
        putAll(ticket, "linkedTickets", detail.path("linkedTickets").valueStream()
                .map(linked -> pick(linked, "number", "status", "subject")).toList(), SHORT, false);
        return ticket;
    }

    static JsonNode services(JsonNode services, Language language) {
        return list("services", services.valueStream().map(service -> {
            var result = pick(service, "id", "category", "priority");
            put(result, "name", language.of(service, "name"));
            put(result, "description", language.of(service, "description"));
            put(result, "whatToWrite", language.of(service, "hint"));
            return result;
        }));
    }

    static JsonNode announcements(JsonNode announcements, Language language) {
        return list("announcements", announcements.valueStream().map(announcement -> {
            var result = pick(announcement, "level", "startsAt", "endsAt", "mainNumber", "ticketNumber");
            put(result, "text", language.of(announcement, "text"));
            return result;
        }));
    }

    static JsonNode templates(JsonNode templates) {
        return list("templates", templates.valueStream().map(template -> pick(template, "title", "body")));
    }

    static JsonNode agents(JsonNode agents) {
        return list("agents", agents.valueStream().map(agent -> pick(agent, "id", "name")));
    }

    static JsonNode statistics(JsonNode stats) {
        var result = pick(stats, "open", "unassigned", "waiting", "overdue", "created", "resolved",
                "averageResolutionHours", "resolvedInTimePercent", "averageRating",
                "byStatus", "byPriority", "byCategory");
        result.set("previous", pick(stats.path("previous"), "from", "to", "created", "resolved",
                "averageResolutionHours", "resolvedInTimePercent", "averageRating"));
        putAll(result, "byService", stats.path("byService").valueStream().map(count -> {
            var service = pick(count, "created", "previousCreated", "resolved", "resolvedInTimePercent");
            put(service, "service", Language.FR.of(count.path("service"), "name"));
            return service;
        }).toList(), SHORT, false);
        putAll(result, "byEntity", stats.path("byEntity").valueStream().map(count -> {
            var entity = pick(count, "count", "previous");
            put(entity, "entity", Language.FR.of(count.path("entity"), "name"));
            return entity;
        }).toList(), SHORT, false);
        return result;
    }

    /** The articles with most of the words, a word in a title counting twice. Of the others the titles. */
    static JsonNode articles(JsonNode articles, String text, Language language) {
        var words = Stream.of(searchable(text).split("[^\\p{L}\\p{N}]+")).filter(word -> word.length() > 2).distinct().toList();
        record Found(JsonNode article, long score) {
        }
        var found = articles.valueStream()
                .map(article -> new Found(article, count(words, article, "title") * 2 + count(words, article, "body")))
                .sorted(Comparator.comparingLong(Found::score).reversed())
                .toList();
        var best = found.stream().limit(ARTICLES_WITH_TEXT).filter(one -> one.score() > 0).map(Found::article).toList();
        var result = JsonNodeFactory.instance.objectNode();
        putAll(result, "articles", best.stream().map(article -> {
            var one = pick(article, "category");
            put(one, "title", language.of(article, "title"));
            put(one, "body", language.of(article, "body"));
            return one;
        }).toList(), LONG + SHORT, false);
        putAll(result, "otherTitles", found.stream().skip(best.size())
                .map(one -> language.of(one.article(), "title")).toList(), SHORT, false);
        return result;
    }

    private static long count(List<String> words, JsonNode article, String field) {
        var text = searchable(Stream.of(Language.values()).map(language -> language.of(article, field).asString(""))
                .reduce("", (all, one) -> all + " " + one));
        return words.stream().filter(text::contains).count();
    }

    /** Without accents, and without the marks and the hamza that Arabic often leaves out. */
    private static String searchable(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
    }

    private static ObjectNode summary(JsonNode ticket) {
        var result = pick(ticket, "number", "status", "priority", "category", "subject", "createdAt",
                "updatedAt", "dueAt", "overdue", "neededOn", "neededBeforeDue", "resolvedAt", "widerProblem");
        put(result, "entity", Language.FR.of(ticket.path("entity"), "name"));
        put(result, "service", Language.FR.of(ticket.path("service"), "name"));
        put(result, "requester", ticket.path("requester").path("name"));
        put(result, "assignee", ticket.path("assignee").path("name"));
        return result;
    }

    private static ObjectNode pick(JsonNode from, String... fields) {
        var result = JsonNodeFactory.instance.objectNode();
        for (var field : fields) {
            put(result, field, from.path(field));
        }
        return result;
    }

    private static void put(ObjectNode to, String field, JsonNode value) {
        var empty = value.isMissingNode() || value.isNull() || value.isBoolean() && !value.asBoolean()
                || value.isString() && value.asString().isEmpty();
        if (!empty) {
            to.set(field, value);
        }
    }

    private static ObjectNode list(String field, Stream<ObjectNode> items) {
        var result = JsonNodeFactory.instance.objectNode();
        // Or an empty answer would not say of what there is nothing.
        result.putArray(field);
        putAll(result, field, items.toList(), LONG, false);
        return result;
    }

    /** Only a text full of signs that JSON has to escape gets here. */
    private static ObjectNode cut(ObjectNode message) {
        var body = message.path("body").asString();
        return message.put("body", body.substring(0, Math.min(body.length(), SHORT / 2))).put("bodyWasCut", true);
    }

    /** As many as fit but at least one, the first or the last ones, and how many are missing. */
    private static void putAll(ObjectNode to, String field, List<? extends JsonNode> items, int maxLength, boolean last) {
        var byImportance = last ? items.reversed() : items;
        var count = 0;
        var length = 0;
        while (count < items.size()
                && ((length += byImportance.get(count).toString().length()) <= maxLength || count == 0)) {
            count++;
        }
        if (items.isEmpty()) {
            return;
        }
        to.putArray(field).addAll(last ? items.subList(items.size() - count, items.size()) : items.subList(0, count));
        if (count < items.size()) {
            to.put(field + "LeftOut", items.size() - count);
        }
    }
}
