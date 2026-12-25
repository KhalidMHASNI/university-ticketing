package io.github.khalidmhasni.ticketing;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/** Each test has its own entity, so the tickets of the other tests do not get in its way. */
class TicketTest extends ApiTest {

    private static final String PRINTER = """
            {"category": "HARDWARE", "priority": "HIGH", "subject": "Imprimante en panne",
             "description": "  الطابعة لا تعمل\\n<b>2e étage</b> 🖨  "}""";
    private static final long MISSING = 0;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private TransactionTemplate transaction;

    private final UUID agentId = UUID.randomUUID();
    private final String agent = KEYCLOAK.token(agentId, "Agent A", "agent");
    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Demandeur A", "requester");
    private UUID entity;

    @BeforeEach
    void signIn() {
        entity = newEntity();
        get("/api/me", agent).expectStatus().isOk();
        attach(requesterId, requester, entity);
    }

    @Test
    void ticketLivesFromNewToClosed() {
        var created = json(post("/api/tickets", requester, PRINTER));
        var number = created.get("number").asLong();
        assertThat(created.get("description").asString()).isEqualTo("  الطابعة لا تعمل\n<b>2e étage</b> 🖨  ");
        assertThat(created.get("subject").asString()).isEqualTo("Imprimante en panne");
        assertThat(created.get("category").asString()).isEqualTo("HARDWARE");
        assertThat(created.get("priority").asString()).isEqualTo("HIGH");
        assertThat(created.get("status").asString()).isEqualTo("NEW");
        assertThat(created.get("entity").get("id").asString()).isEqualTo(entity.toString());
        assertThat(created.get("requester").get("name").asString()).isEqualTo("Demandeur A");
        assertThat(created.get("assignee").isNull()).isTrue();
        assertThat(created.get("allowedStatuses")).isEmpty();
        assertThat(created.get("updatedAt")).isEqualTo(created.get("createdAt"));

        var assigned = json(assign(number, agent, agentId));
        assertThat(assigned.get("assignee").get("id").asString()).isEqualTo(agentId.toString());
        assertThat(updatedAt(assigned)).isAfter(updatedAt(created));
        var started = json(move(number, agent, "IN_PROGRESS"));
        assertThat(updatedAt(started)).isAfter(updatedAt(assigned));
        reply(number, agent, "Quel étage ?").expectStatus().isOk()
                .expectBody().jsonPath("$.messages[0].internal").isEqualTo(false);
        move(number, agent, "WAITING").expectStatus().isOk();
        reply(number, requester, "Le 2e").expectStatus().isOk()
                .expectBody().jsonPath("$.status").isEqualTo("IN_PROGRESS");
        move(number, agent, "RESOLVED").expectStatus().isOk();
        move(number, requester, "IN_PROGRESS").expectStatus().isOk();
        move(number, agent, "RESOLVED").expectStatus().isOk();
        move(number, agent, "CLOSED").expectStatus().isOk();

        expectProblem(reply(number, requester, "Merci"), CONFLICT);
        expectProblem(note(number, agent, "Fin"), CONFLICT);
        expectProblem(assign(number, agent, null), CONFLICT);

        var ticket = json(get(path(number), requester));
        assertThat(ticket.get("messages").valueStream().map(message ->
                message.get("author").get("name").asString() + ": " + message.get("body").asString()))
                .containsExactly("Agent A: Quel étage ?", "Demandeur A: Le 2e");
        assertThat(history(ticket)).containsExactly(
                "Demandeur A CREATED null NEW",
                "Agent A ASSIGNEE null Agent A",
                "Agent A STATUS NEW IN_PROGRESS",
                "Agent A STATUS IN_PROGRESS WAITING",
                "Demandeur A STATUS WAITING IN_PROGRESS",
                "Agent A STATUS IN_PROGRESS RESOLVED",
                "Demandeur A STATUS RESOLVED IN_PROGRESS",
                "Agent A STATUS IN_PROGRESS RESOLVED",
                "Agent A STATUS RESOLVED CLOSED");

        var journey = ticket.get("journey");
        assertThat(journey.valueStream().map(step -> step.get("status").asString())).containsExactly(
                "NEW", "IN_PROGRESS", "WAITING", "IN_PROGRESS", "RESOLVED", "IN_PROGRESS", "RESOLVED", "CLOSED");
        assertThat(journey.valueStream().map(step -> step.get("at"))).containsExactlyElementsOf(
                ticket.get("history").valueStream().filter(entry -> !entry.get("type").asString().equals("ASSIGNEE"))
                        .map(entry -> entry.get("at")).toList());
        assertThat(json(get("/api/tickets", requester)).get("items").valueStream()
                .filter(item -> item.get("number").asLong() == number).findFirst().orElseThrow().get("journey")).isEqualTo(journey);
    }

    @ParameterizedTest
    @CsvSource({
            "requester, NEW,         ''",
            "requester, IN_PROGRESS, ''",
            "requester, WAITING,     ''",
            "requester, RESOLVED,    IN_PROGRESS",
            "requester, CLOSED,      ''",
            "agent,     NEW,         IN_PROGRESS",
            "agent,     IN_PROGRESS, WAITING RESOLVED",
            "agent,     WAITING,     IN_PROGRESS",
            "agent,     RESOLVED,    CLOSED IN_PROGRESS",
            "agent,     CLOSED,      ''",
    })
    void onlyTheseMovesAreAllowed(String role, String from, String allowed) {
        var token = role.equals("agent") ? agent : requester;
        var number = create();
        for (var to : List.of("NEW", "IN_PROGRESS", "WAITING", "RESOLVED", "CLOSED")) {
            forceStatus(number, from);
            assertThat(json(get(path(number), token)).get("allowedStatuses").valueStream().map(JsonNode::asString))
                    .containsExactlyInAnyOrder(allowed.isEmpty() ? new String[0] : allowed.split(" "));

            var response = move(number, token, to);
            if (Arrays.asList(allowed.split(" ")).contains(to)) {
                response.expectStatus().isOk().expectBody().jsonPath("$.status").isEqualTo(to);
            } else {
                expectProblem(response, CONFLICT);
            }
        }
    }

    @Test
    void ticketsBelongToTheEntity() {
        var number = create();
        var colleague = attachedRequester(entity);
        get(path(number), colleague).expectStatus().isOk();
        reply(number, colleague, "Moi aussi").expectStatus().isOk();

        for (var elsewhere : new UUID[] {newEntity(), null}) {
            expectInvisible(number, attachedRequester(elsewhere));
        }
    }

    /** Someone has to answer the questions about it, and the entity still has the problem. */
    @Test
    void whoeverChangesEntityKeepsTheTicketsTheyOpenedAndNoOthers() {
        var number = create();
        var colleague = attachedRequester(entity);
        var other = create(colleague);
        for (var elsewhere : new UUID[] {newEntity(), null}) {
            attach(requesterId, requester, elsewhere);

            get(path(number), requester).expectStatus().isOk().expectBody()
                    .jsonPath("$.entity.id").isEqualTo(entity.toString());
            assertThat(json(get("/api/tickets", requester)).get("items").valueStream().map(t -> t.get("number").asLong()))
                    .containsExactly(number);
            reply(number, requester, "Le 2e étage").expectStatus().isOk();
            expectProblem(get(path(other), requester), NOT_FOUND);
            get(path(number), colleague).expectStatus().isOk();
        }
        expectProblem(post("/api/tickets", requester, PRINTER), FORBIDDEN);
    }

    /** Or a ticket that was late could be made to have been on time. */
    @Test
    void newPriorityDoesNotMoveTheDueDateOfAResolvedTicket() {
        var number = create();
        move(number, agent, "IN_PROGRESS").expectStatus().isOk();
        move(number, agent, "RESOLVED").expectStatus().isOk();
        var dueAt = json(get(path(number), agent)).get("dueAt").asString();

        var changed = json(put(path(number) + "/classification", agent, """
                {"category": "OTHER", "priority": "LOW"}"""));
        assertThat(changed.get("priority").asString()).isEqualTo("LOW");
        assertThat(changed.get("dueAt").asString()).isEqualTo(dueAt);

        // A reopening starts a new period, with the hours of the new priority
        assertThat(json(move(number, requester, "IN_PROGRESS")).get("dueAt").asString()).isGreaterThan(dueAt);
    }

    /** Refusals are the same for a ticket of another entity and for one that does not exist. */
    private void expectInvisible(long number, String token) {
        assertThat(json(get("/api/tickets", token)).get("totalItems").asLong()).isZero();
        assertThat(json(get("/api/tickets?entityId=" + entity, token)).get("items")).isEmpty();
        for (var target : List.of(number, MISSING)) {
            expectProblem(get(path(target), token), NOT_FOUND);
            expectProblem(reply(target, token, "Bonjour"), NOT_FOUND);
            expectProblem(move(target, token, "IN_PROGRESS"), NOT_FOUND);
            expectProblem(note(target, token, "Bonjour"), FORBIDDEN);
            expectProblem(assign(target, token, agentId), FORBIDDEN);
        }
    }

    @Test
    void requesterCannotNoticeInternalNotes() {
        var number = create();
        create();
        // The status in which a public reply from the requester would move the ticket
        forceStatus(number, "WAITING");
        var ticket = json(get(path(number), requester));
        var list = json(get("/api/tickets", requester));

        note(number, agent, "Encore eux").expectStatus().isOk()
                .expectBody().jsonPath("$.messages[0].internal").isEqualTo(true);

        assertThat(json(get(path(number), requester))).isEqualTo(ticket);
        assertThat(json(get("/api/tickets", requester))).isEqualTo(list);
        expectProblem(note(number, requester, "Et moi ?"), FORBIDDEN);
        assertThat(json(get(path(number), agent)).get("messages")).hasSize(1);
        // Nor may a gap in the numbers of the messages give the note away
        reply(number, requester, "Merci").expectStatus().isOk()
                .expectBody().jsonPath("$.messages[*].id").isEqualTo(List.of(1));
    }

    @Test
    void replyFromAnAgentLeavesAWaitingTicketWaiting() {
        var number = create();
        forceStatus(number, "WAITING");

        var ticket = json(reply(number, agent, "Une précision"));

        assertThat(ticket.get("status").asString()).isEqualTo("WAITING");
        assertThat(history(ticket)).containsExactly("Demandeur A CREATED null NEW", "Agent A ASSIGNEE null Agent A");
    }

    @Test
    void strangerIsRefusedWithoutWaitingForTheLock() {
        var number = create();
        var stranger = attachedRequester(newEntity());

        transaction.executeWithoutResult(status -> {
            jdbc.sql("SELECT number FROM ticket WHERE number = ? FOR UPDATE").param(number)
                    .query(Long.class).single();
            // The time limit only matters on failure: the request would wait for this transaction, which waits for it.
            assertTimeoutPreemptively(Duration.ofSeconds(10), () -> {
                expectProblem(reply(number, stranger, "Bonjour"), NOT_FOUND);
                expectProblem(move(number, stranger, "IN_PROGRESS"), NOT_FOUND);
            });
        });
    }

    @Test
    void publicReplyBringsTheTicketToTheTop() {
        var first = create();
        var second = create();
        assertThat(numbers(get("/api/tickets", requester))).containsExactly(second, first);

        reply(first, agent, "Bonjour").expectStatus().isOk();
        assertThat(numbers(get("/api/tickets", requester))).containsExactly(first, second);
    }

    @Test
    void listHasPagesOfTwentyWithAStableOrder() {
        var expected = new ArrayList<>(IntStream.range(0, 25).mapToObj(i -> create()).toList());
        Collections.reverse(expected);
        jdbc.sql("UPDATE ticket SET updated_at = now() WHERE entity_id = ?").param(entity).update();

        var pages = Stream.of(0, 1, 2, Integer.MAX_VALUE)
                .map(page -> json(get("/api/tickets?page=" + page, requester))).toList();

        assertThat(pages).allSatisfy(page -> {
            assertThat(page.get("totalItems").asLong()).isEqualTo(25);
            assertThat(page.get("totalPages").asInt()).isEqualTo(2);
        });
        assertThat(pages.stream().map(page -> page.get("page").asInt())).containsExactly(0, 1, 2, Integer.MAX_VALUE);
        assertThat(pages.stream().map(page -> page.get("items").size())).containsExactly(20, 5, 0, 0);
        assertThat(pages.stream().flatMap(page -> page.get("items").valueStream())
                .map(ticket -> ticket.get("number").asLong())).isEqualTo(expected);
    }

    @Test
    void agentFiltersByEntityAndStatus() {
        var waiting = create();
        var untouched = create();
        forceStatus(waiting, "WAITING");
        var other = newEntity();
        var otherTicket = create(attachedRequester(other));

        assertThat(numbers(get("/api/tickets?entityId=" + entity, agent))).containsExactly(untouched, waiting);
        for (var filtered : List.of(json(get("/api/tickets?status=WAITING&entityId=" + entity, agent)),
                json(get("/api/tickets?status=WAITING", requester)))) {
            assertThat(numbers(filtered)).containsExactly(waiting);
            assertThat(filtered.get("totalItems").asLong()).isEqualTo(1);
            assertThat(filtered.get("totalPages").asInt()).isEqualTo(1);
        }
        assertThat(numbers(get("/api/tickets", agent))).startsWith(otherTicket, untouched, waiting);
        // Ignored for a requester
        assertThat(numbers(get("/api/tickets?entityId=" + other, requester))).containsExactly(untouched, waiting);
    }

    @ParameterizedTest
    @ValueSource(strings = {"?page=-1", "?page=abc", "?page=99999999999", "?status=OPEN", "?entityId=abc", "/abc"})
    void invalidAddressIsRejected(String end) {
        expectProblem(get("/api/tickets" + end, agent), BAD_REQUEST);
    }

    @Test
    void invalidTicketIsRejected() {
        for (var subject : List.of("null", "\" \"", "\"a\\u0000b\"", "\"" + "x".repeat(151) + "\"")) {
            expectProblem(post("/api/tickets", requester,
                    PRINTER.replace("\"Imprimante en panne\"", subject)), BAD_REQUEST);
        }
        for (var description : List.of("", "a\\u0000b", "x".repeat(5001))) {
            expectProblem(post("/api/tickets", requester, """
                    {"category": "OTHER", "priority": "LOW", "subject": "Test", "description": "%s"}"""
                    .formatted(description)), BAD_REQUEST);
        }
        for (var category : List.of("null", "\"PRINTER\"", "\"\"", "0", "\"0\"")) {
            expectProblem(post("/api/tickets", requester, PRINTER.replace("\"HARDWARE\"", category)), BAD_REQUEST);
        }
        assertThat(numbers(get("/api/tickets", requester))).isEmpty();
    }

    @Test
    void invalidChangeIsRejected() {
        var number = create();

        for (var body : List.of("{}", "{\"body\": \" \"}", "{\"body\": \"a\\u0000b\"}",
                "{\"body\": \"%s\"}".formatted("x".repeat(5001)))) {
            expectProblem(post(path(number) + "/messages", requester, body), BAD_REQUEST);
        }
        for (var body : List.of("{}", "{\"status\": \"OPEN\"}", "{\"status\": 1}", "{\"status\": \"\"}")) {
            expectProblem(put(path(number) + "/status", agent, body), BAD_REQUEST);
        }
        for (var body : List.of("{}", "{\"assigneeId\": \"\"}", "{\"assigneeId\": \"%s\"}".formatted(requesterId),
                "{\"assigneeId\": \"%s\"}".formatted(UUID.randomUUID()))) {
            expectProblem(put(path(number) + "/assignee", agent, body), BAD_REQUEST);
        }
        assertThat(history(json(get(path(number), agent)))).containsExactly("Demandeur A CREATED null NEW");
    }

    @Test
    void historyKeepsNamesAndSkipsAssignmentsThatChangeNothing() {
        var number = create();
        var assigned = json(assign(number, agent, agentId));
        assertThat(json(assign(number, agent, agentId))).isEqualTo(assigned);

        var renamed = KEYCLOAK.token(agentId, "Agent A bis", "agent");
        var unassigned = json(assign(number, renamed, null));

        assertThat(unassigned.get("assignee").isNull()).isTrue();
        assertThat(history(unassigned)).containsExactly(
                "Demandeur A CREATED null NEW", "Agent A ASSIGNEE null Agent A", "Agent A bis ASSIGNEE Agent A bis null");
    }

    @RepeatedTest(10)
    void requestSentAgainReturnsTheFirstTicket() throws Exception {
        var request = "{\"requestId\": \"%s\", ".formatted(UUID.randomUUID()) + PRINTER.substring(1);

        assertThat(simultaneously(() -> post("/api/tickets", requester, request))).containsOnly(201);

        var again = json(post("/api/tickets", requester, request.replace("Imprimante", "Souris")));
        assertThat(again.get("subject").asString()).isEqualTo("Imprimante en panne");
        assertThat(history(again)).hasSize(1);
        assertThat(json(get("/api/tickets", requester)).get("totalItems").asLong()).isEqualTo(1);
        // The id is the requester's own: with somebody else's, one opens one's own ticket
        var other = json(post("/api/tickets", attachedRequester(entity), request));
        assertThat(other.get("number")).isNotEqualTo(again.get("number"));
        assertThat(create()).isNotEqualTo(create());
    }

    @RepeatedTest(10)
    void messageSentAgainIsWrittenAndMovesTheTicketOnce() throws Exception {
        var number = create();
        var request = "{\"requestId\": \"%s\", \"body\": \"Voici\", \"status\": \"RESOLVED\", \"version\": %d}"
                .formatted(UUID.randomUUID(), json(get(path(number), agent)).get("version").asInt());

        assertThat(simultaneously(() -> post(path(number) + "/messages", agent, request))).containsOnly(200);

        var ticket = json(get(path(number), agent));
        assertThat(ticket.get("messages")).hasSize(1);
        assertThat(history(ticket)).filteredOn(entry -> entry.contains("STATUS")).hasSize(1);
        // Later, with another button, after the requester reopened it: it stays reopened
        move(number, requester, "IN_PROGRESS").expectStatus().isOk();
        var again = json(post(path(number) + "/messages", agent, request.replace("RESOLVED", "WAITING")));
        assertThat(again.get("status").asString()).isEqualTo("IN_PROGRESS");
        assertThat(again.get("messages")).hasSize(1);
        // The id is the author's own, and for one ticket
        var plain = request.replaceFirst(", \"status.*", "}");
        assertThat(json(post(path(number) + "/messages", requester, plain)).get("messages")).hasSize(2);
        assertThat(json(post(path(create()) + "/messages", agent, plain)).get("messages")).hasSize(1);
    }

    @RepeatedTest(10)
    void simultaneousMovesSucceedOnce() throws Exception {
        var number = create();

        var statuses = simultaneously(() -> move(number, agent, "IN_PROGRESS"));

        assertThat(statuses).containsOnly(200, 409).containsOnlyOnce(200);
        assertThat(history(json(get(path(number), agent)))).hasSize(2);
    }

    @RepeatedTest(10)
    void simultaneousRepliesMoveAWaitingTicketOnce() throws Exception {
        var number = create();
        forceStatus(number, "WAITING");

        assertThat(simultaneously(() -> reply(number, requester, "Voici"))).containsOnly(200);

        var ticket = json(get(path(number), agent));
        assertThat(ticket.get("messages")).hasSize(16);
        assertThat(history(ticket)).containsExactly("Demandeur A CREATED null NEW", "Demandeur A STATUS WAITING IN_PROGRESS");
    }

    @RepeatedTest(10)
    void simultaneousAssignmentsAreRecordedOnce() throws Exception {
        var number = create();

        assertThat(simultaneously(() -> assign(number, agent, agentId))).containsOnly(200);

        assertThat(history(json(get(path(number), agent)))).hasSize(2);
    }

    private static List<Integer> simultaneously(Callable<ResponseSpec> request) throws Exception {
        var statuses = new ArrayList<Integer>();
        try (var executor = Executors.newFixedThreadPool(16)) {
            for (var response : executor.invokeAll(Collections.nCopies(16, request))) {
                statuses.add(response.get().returnResult(String.class).getStatus().value());
            }
        }
        return statuses;
    }

    private UUID newEntity() {
        return jdbc.sql("INSERT INTO entity (name_fr, name_ar, name_en) VALUES ('Test', 'Test', 'Test') RETURNING id")
                .query(UUID.class).single();
    }

    private void attach(UUID user, String token, UUID entity) {
        get("/api/me", token).expectStatus().isOk();
        jdbc.sql("UPDATE app_user SET entity_id = :entity WHERE id = :user")
                .param("entity", entity).param("user", user).update();
    }

    private String attachedRequester(UUID entity) {
        var id = UUID.randomUUID();
        var token = KEYCLOAK.token(id, "Demandeur B", "requester");
        attach(id, token, entity);
        return token;
    }

    private void forceStatus(long number, String status) {
        jdbc.sql("UPDATE ticket SET status = ? WHERE number = ?").params(status, number).update();
    }

    private long create() {
        return create(requester);
    }

    @ParameterizedTest
    @CsvSource({
            "NEW,         ,         IN_PROGRESS",
            "IN_PROGRESS, ,         IN_PROGRESS",
            "WAITING,     ,         WAITING",
            "RESOLVED,    ,         RESOLVED",
            "NEW,         WAITING,  WAITING",
            "NEW,         RESOLVED, RESOLVED",
            "IN_PROGRESS, WAITING,  WAITING",
            "IN_PROGRESS, RESOLVED, RESOLVED",
            "WAITING,     WAITING,  WAITING",
            "WAITING,     RESOLVED, RESOLVED",
    })
    void replyTakesTheTicketAndMovesItInOneStep(String from, String asked, String to) {
        var number = create(requester);
        forceStatus(number, from);

        var ticket = json(replyAnd(number, agent, asked, null));

        assertThat(ticket.get("status").asString()).isEqualTo(to);
        assertThat(ticket.get("messages")).hasSize(1);
        assertThat(ticket.get("assignee").get("id").asString()).isEqualTo(agentId.toString());
        var moved = "Agent A STATUS %s %s".formatted(from, to);
        assertThat(history(ticket)).containsExactlyElementsOf(from.equals(to)
                ? List.of("Demandeur A CREATED null NEW", "Agent A ASSIGNEE null Agent A")
                : List.of("Demandeur A CREATED null NEW", "Agent A ASSIGNEE null Agent A", moved));
    }

    @Test
    void replyLeavesTheTicketOfAColleagueWithThem() {
        var number = create(requester);
        var colleague = UUID.randomUUID();
        get("/api/me", KEYCLOAK.token(colleague, "Agent B", "agent")).expectStatus().isOk();
        assign(number, agent, colleague).expectStatus().isOk();

        var ticket = json(reply(number, agent, "Elle arrive"));
        assertThat(ticket.get("status").asString()).isEqualTo("NEW");
        assertThat(ticket.get("assignee").get("id").asString()).isEqualTo(colleague.toString());

        assertThat(json(replyAnd(number, agent, "RESOLVED", null)).get("assignee").get("id").asString())
                .isEqualTo(colleague.toString());
        // A note is not an answer
        var other = create(requester);
        note(other, agent, "À voir").expectStatus().isOk()
                .expectBody().jsonPath("$.status").isEqualTo("NEW").jsonPath("$.assignee").isEqualTo(null);
    }

    @Test
    void replyThatCannotMoveTheTicketIsNotSentAtAll() {
        var number = create(requester);
        var version = json(get(path(number), agent)).get("version").asInt();
        assign(number, agent, agentId).expectStatus().isOk();

        expectProblem(replyAnd(number, agent, "RESOLVED", version), CONFLICT);
        for (var status : List.of("NEW", "IN_PROGRESS", "CLOSED")) {
            expectProblem(replyAnd(number, agent, status, null), BAD_REQUEST);
        }
        expectProblem(post(path(number) + "/messages", agent,
                "{\"body\": \"x\", \"internal\": true, \"status\": \"RESOLVED\"}"), BAD_REQUEST);
        // The same for a ticket that does not exist, or the answer would tell
        expectProblem(replyAnd(number, requester, "RESOLVED", null), FORBIDDEN);
        expectProblem(replyAnd(MISSING, requester, "RESOLVED", null), FORBIDDEN);
        for (var status : List.of("RESOLVED", "CLOSED")) {
            forceStatus(number, status);
            expectProblem(replyAnd(number, agent, "RESOLVED", null), CONFLICT);
        }

        assertThat(json(get(path(number), agent)).get("messages")).isEmpty();
    }

    private ResponseSpec replyAnd(long number, String token, String status, Integer version) {
        return post(path(number) + "/messages", token, "{\"body\": \"Voilà\", \"status\": %s, \"version\": %s}"
                .formatted(status == null ? "null" : '"' + status + '"', version));
    }

    private long create(String token) {
        return json(post("/api/tickets", token, PRINTER)).get("number").asLong();
    }

    private ResponseSpec reply(long number, String token, String text) {
        return post(path(number) + "/messages", token, "{\"body\": \"%s\"}".formatted(text));
    }

    private ResponseSpec note(long number, String token, String text) {
        return post(path(number) + "/messages", token, "{\"body\": \"%s\", \"internal\": true}".formatted(text));
    }

    private ResponseSpec move(long number, String token, String status) {
        return put(path(number) + "/status", token, "{\"status\": \"%s\"}".formatted(status));
    }

    private ResponseSpec assign(long number, String token, UUID assignee) {
        var id = assignee == null ? "null" : "\"%s\"".formatted(assignee);
        return put(path(number) + "/assignee", token, "{\"assigneeId\": %s}".formatted(id));
    }

    private static String path(long number) {
        return "/api/tickets/" + number;
    }

    private static JsonNode json(ResponseSpec response) {
        return response.expectStatus().is2xxSuccessful().expectBody(JsonNode.class).returnResult().getResponseBody();
    }

    private static OffsetDateTime updatedAt(JsonNode ticket) {
        return OffsetDateTime.parse(ticket.get("updatedAt").asString());
    }

    private static List<Long> numbers(ResponseSpec response) {
        return numbers(json(response));
    }

    private static List<Long> numbers(JsonNode page) {
        return page.get("items").valueStream().map(ticket -> ticket.get("number").asLong()).toList();
    }

    private static List<String> history(JsonNode ticket) {
        return ticket.get("history").valueStream().map(entry -> "%s %s %s %s".formatted(
                entry.get("actor").get("name").asString(), entry.get("type").asString(),
                entry.get("from").asString("null"), entry.get("to").asString("null"))).toList();
    }
}
