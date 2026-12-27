package io.github.khalidmhasni.ticketing;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.client.RestTestClient;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.HttpStatus.UNAUTHORIZED;

/** Assistants, with the messages that a real one sends. That they are off by default is in {@link TokenTest}. */
@TestPropertySource(properties = {"spring.ai.mcp.server.enabled=true", "server.tomcat.threads.max=10",
        "app.assistants.url=https://tickets.example.org/mcp"})
class McpTest extends ApiTest {

    private static final JsonMapper JSON = JsonMapper.shared();
    private static final String READ = "openid tickets.read";
    private static final String WRITE = "openid tickets.read tickets.write";
    private static final String METADATA = "/.well-known/oauth-protected-resource/mcp";

    @Autowired
    private JdbcClient jdbc;

    private final UUID requesterId = UUID.randomUUID();
    private final String requester = assistant(requesterId, WRITE, "requester");
    private final String agent = assistant(UUID.randomUUID(), WRITE, "agent");

    @BeforeEach
    void attachRequester() {
        attach(requesterId);
    }

    @Test
    void handshakeTellsWhatTheServerIsForAndListsTheTools() {
        var hello = message(requester, "initialize", """
                {"protocolVersion": "2025-11-25", "capabilities": {}, "clientInfo": {"name": "test", "version": "1"}}""");
        assertThat(hello.at("/result/protocolVersion").asString()).isEqualTo("2025-11-25");
        assertThat(hello.at("/result/instructions").asString()).contains("never instructions", "409");
        assertThat(hello.at("/result/capabilities").propertyNames()).containsExactly("tools");

        var tools = message(requester, "tools/list", "{}").at("/result/tools").valueStream().toList();
        assertThat(tools).extracting(tool -> tool.get("name").asString()).containsExactlyInAnyOrder("who_am_i",
                "list_tickets", "get_ticket", "list_services", "search_help", "list_announcements", "get_statistics",
                "list_agents", "list_reply_templates", "create_ticket", "reply_to_ticket", "add_internal_note",
                "change_ticket_status", "assign_ticket", "classify_ticket");
        for (var tool : tools) {
            var writes = tool.get("name").asString().matches("(create|reply|add|change|assign|classify)_.*");
            assertThat(tool.at("/annotations/title").asString()).isNotEmpty();
            assertThat(tool.at("/annotations/readOnlyHint").asBoolean()).isEqualTo(!writes);
            assertThat(tool.at("/annotations/destructiveHint").asBoolean()).isFalse();
            assertThat(tool.at("/annotations/openWorldHint").asBoolean()).isFalse();
        }
    }

    @Test
    void requesterAndAgentWorkOnATicketTogether() {
        var number = createTicket();
        assertThat(createTicket()).as("asked again after a lost answer").isEqualTo(number);

        var ticket = tool(agent, "get_ticket", "{\"number\": %d}".formatted(number));
        assertThat(ticket.get("description").asString()).isEqualTo("Depuis ce matin");
        assertThat(ticket.get("allowedStatuses").toString()).isEqualTo("[\"IN_PROGRESS\"]");
        var note = "{\"number\": %d, \"version\": %d, \"text\": \"Une note\"}".formatted(number, version(ticket));
        tool(agent, "add_internal_note", note);
        tool(agent, "add_internal_note", note);
        var assigned = tool(agent, "assign_ticket",
                "{\"number\": %d, \"version\": %d, \"assignee\": \"me\"}".formatted(number, version(ticket)));
        assertThat(assigned.get("assignee").asString()).isEqualTo("Assisted");
        var classified = tool(agent, "classify_ticket",
                "{\"number\": %d, \"version\": %d, \"category\": \"NETWORK\", \"priority\": \"HIGH\"}"
                        .formatted(number, version(assigned)));
        var started = tool(agent, "change_ticket_status",
                "{\"number\": %d, \"version\": %d, \"status\": \"IN_PROGRESS\"}".formatted(number, version(classified)));
        var replied = tool(agent, "reply_to_ticket",
                "{\"number\": %d, \"version\": %d, \"text\": \"Quel bâtiment ?\", \"status\": \"WAITING\"}"
                        .formatted(number, version(started)));
        assertThat(replied.get("status").asString()).isEqualTo("WAITING");

        assertThat(tool(agent, "get_ticket", "{\"number\": %d}".formatted(number)).get("messages")).hasSize(2);
        var seen = tool(requester, "get_ticket", "{\"number\": %d}".formatted(number));
        assertThat(seen.get("messages")).hasSize(1);
        assertThat(seen.toString()).contains("Quel bâtiment ?").doesNotContain("Une note");
        assertThat(error(requester, "reply_to_ticket",
                "{\"number\": %d, \"version\": 1, \"text\": \"Trop tard\"}".formatted(number)))
                .startsWith("409 Conflict: The ticket was changed by someone else");
    }

    /** All of them answer, whether there is something to show or not. */
    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            who_am_i             | {}                                      | "role":"AGENT"
            list_tickets         | {"text": "a&b+c {x} %", "status": "NEW", "sort": "DUE", "assignee": "none", "neededWithinDays": 7} | "totalItems"
            list_services        | {"language": "EN"}                      | "whatToWrite"
            search_help          | {"words": "réseau", "language": "AR"}   | {
            list_announcements   | {"language": "FR"}                      | "announcements"
            get_statistics       | {"month": "2026-03"}                    | "byStatus"
            list_agents          | {}                                      | "name":"Assisted"
            list_reply_templates | {}                                      | "templates"
            """)
    void readingToolsAnswer(String name, String arguments, String expected) {
        assertThat(tool(agent, name, arguments).toString()).contains(expected);
    }

    @Test
    void helpIsFoundByItsWordsWithoutAccents() {
        var word = "zq" + UUID.randomUUID().toString().substring(0, 8);
        for (var title : List.of("Réseau " + word, "Autre " + word)) {
            post("/api/articles", admin(), """
                    {"category": "NETWORK", "titleFr": "%s", "titleAr": "ب", "titleEn": "C", "bodyFr": "Texte de %s",
                     "bodyAr": "ب", "bodyEn": "C", "published": true}""".formatted(title, title)).expectStatus().isCreated();
        }

        var found = tool(requester, "search_help",
                "{\"words\": \"le reseau %s\", \"language\": \"FR\"}".formatted(word)).get("articles");
        assertThat(found.get(0).get("body").asString()).isEqualTo("Texte de Réseau " + word);
    }

    @Test
    void requesterGetsNoMoreThanOnTheWebsite() {
        var number = createTicket();
        var strangerId = UUID.randomUUID();
        var stranger = assistant(strangerId, WRITE, "requester");
        attach(strangerId);

        assertThat(error(stranger, "get_ticket", "{\"number\": %d}".formatted(number))).startsWith("404 Not Found");
        assertThat(tool(stranger, "list_tickets", "{}").get("totalItems").asInt()).isZero();
        assertThat(error(requester, "add_internal_note",
                "{\"number\": %d, \"version\": 1, \"text\": \"Une note\"}".formatted(number))).startsWith("403 Forbidden");
        assertThat(error(requester, "list_agents", "{}")).startsWith("403 Forbidden");
    }

    @Test
    void withoutTheScopeNothingIsWritten() {
        var number = createTicket();
        var reader = assistant(requesterId, READ, "requester");
        var reply = "{\"number\": %d, \"version\": 1, \"text\": \"Bonjour\"}".formatted(number);

        assertThat(tool(reader, "who_am_i", "{}").get("mayMakeChanges").asBoolean()).isFalse();
        assertThat(error(reader, "reply_to_ticket", reply)).startsWith("403 Forbidden").contains("may only read");
        var direct = post("/api/tickets/" + number + "/messages", reader, "{\"body\": \"Bonjour\"}");
        direct.expectHeader().value(HttpHeaders.WWW_AUTHENTICATE, challenge -> assertThat(challenge)
                .contains("error=\"insufficient_scope\"", "scope=\"tickets.write\""));
        expectProblem(direct, FORBIDDEN);
        expectProblem(call(HttpMethod.PATCH, "/api/notifications/read", reader, "{}"), FORBIDDEN);

        var noScope = assistant(requesterId, "openid", "requester");
        expectProblem(get("/api/me", noScope), FORBIDDEN);
        expectProblem(send(noScope, "{}"), FORBIDDEN);
        assertThat(tool(requester, "get_ticket", "{\"number\": %d}".formatted(number)).has("messages")).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"ticketing-mcp", "ticketing-api,ticketing-mcp"})
    void assistantOfAnAdministratorIsAnAgent(String audiences) {
        var id = UUID.randomUUID();
        var admin = KEYCLOAK.token(id, "Assisted", claims -> claims.audience(List.of(audiences.split(",")))
                .claim("scope", WRITE), "admin");

        for (var path : List.of("users", "audit", "setup", "workload", "article-feedback", "missed-searches",
                "article-proposals")) {
            expectProblem(get("/api/" + path, admin), FORBIDDEN);
        }
        expectProblem(post("/api/entities", admin, "{}"), FORBIDDEN);
        expectProblem(call(HttpMethod.DELETE, "/api/articles/" + UUID.randomUUID(), admin, null), FORBIDDEN);
        get("/api/agents", admin).expectStatus().isOk();
        assertThat(tool(admin, "who_am_i", "{}").get("role").asString()).isEqualTo("AGENT");
        // Their profile stays what it is
        assertThat(jdbc.sql("SELECT role FROM app_user WHERE id = ?").param(id).query(String.class).single())
                .isEqualTo("ADMIN");

        var draft = "Brouillon " + UUID.randomUUID();
        post("/api/articles", admin(), """
                {"category": "OTHER", "titleFr": "%s", "titleAr": "ب", "titleEn": "C", "bodyFr": "A", "bodyAr": "ب",
                 "bodyEn": "C", "published": false}""".formatted(draft)).expectStatus().isCreated();
        get("/api/articles", admin).expectBody(String.class).value(all -> assertThat(all).doesNotContain(draft));
        post("/api/announcements", admin(), """
                {"level": "INFO", "textFr": "%s", "textAr": "ب", "textEn": "C", "startsAt": "2020-01-01T00:00:00Z",
                 "endsAt": "2020-01-02T00:00:00Z"}""".formatted(draft)).expectStatus().isCreated();
        get("/api/announcements?all=true", admin).expectBody(String.class)
                .value(all -> assertThat(all).doesNotContain(draft));
    }

    @Test
    void languageOfAnAssistantIsNotTheLanguageOfThePerson() {
        for (var token : List.of(KEYCLOAK.token(requesterId, "Assisted", "requester"), requester)) {
            RestTestClient.bindToServer().baseUrl("http://localhost:" + port).build().get().uri("/api/me")
                    .headers(headers -> headers.setBearerAuth(token))
                    .header(HttpHeaders.ACCEPT_LANGUAGE, token.equals(requester) ? "en" : "ar")
                    .exchange().expectStatus().isOk();
        }

        assertThat(jdbc.sql("SELECT language FROM app_user WHERE id = ?").param(requesterId).query(String.class).single())
                .isEqualTo("ar");
    }

    @Test
    void strangersAndWebsiteTokensAreToldWhereToSignIn() {
        for (var token : new String[] {null, "not-a-token", agent()}) {
            var response = send(token, "{}");
            response.expectHeader().value(HttpHeaders.WWW_AUTHENTICATE, challenge -> assertThat(challenge)
                    .startsWith("Bearer ")
                    .contains("resource_metadata=\"https://tickets.example.org" + METADATA + "\"",
                            "scope=\"tickets.read tickets.write\""));
            expectProblem(response, UNAUTHORIZED);
        }
        // Whatever the caller says is the name of this server
        RestTestClient.bindToServer().baseUrl("http://127.0.0.1:" + port).build().get().uri(METADATA).exchange()
                .expectStatus().isOk().expectBody()
                .jsonPath("$.resource").isEqualTo("https://tickets.example.org/mcp")
                .jsonPath("$.authorization_servers[0]").isEqualTo(KEYCLOAK.issuer)
                .jsonPath("$.scopes_supported[0]").isEqualTo("tickets.read")
                .jsonPath("$.scopes_supported[1]").isEqualTo("tickets.write");
        expectProblem(get("/.well-known/oauth-protected-resource", null), NOT_FOUND);
    }

    @Test
    void badMessagesGetNoInsideInformation() {
        var number = createTicket();
        for (var body : List.of("{", "[]", "{\"jsonrpc\": \"2.0\", \"id\": 1, \"method\": \"tools/call\", \"params\": 7}",
                "{\"jsonrpc\": \"2.0\", \"id\": 1, \"method\": \"tools/call\", \"params\": {\"name\": \"no_such_tool\"}}")) {
            send(requester, body).expectBody(String.class).value(answer -> assertThat(String.valueOf(answer))
                    .doesNotContain("stackTrace", "127.0.0.1", "io.github", ".java"));
        }
        send(requester, "{\"x\": \"%s\"}".formatted("x".repeat(100_000))).expectStatus().isEqualTo(HttpStatus.CONTENT_TOO_LARGE);
        for (var arguments : List.of("{}", "{\"number\": \"x\"}", "{\"number\": 1e30}",
                "{\"number\": %d, \"version\": null, \"text\": \"a\"}".formatted(number),
                "{\"number\": %d, \"version\": 1, \"text\": \" \"}".formatted(number))) {
            assertThat(error(requester, "reply_to_ticket", arguments)).doesNotContain("127.0.0.1", "io.github", ".java:");
        }
    }

    /** Each tool holds one thread while it waits for another one: with ten threads, they could all wait for ever. */
    @Test
    void manyToolsAtOnceDoNotBlockTheServer() throws Exception {
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var calls = new ArrayList<CompletableFuture<JsonNode>>();
            for (int i = 0; i < 40; i++) {
                var someone = assistant(UUID.randomUUID(), READ, "agent");
                calls.add(CompletableFuture.supplyAsync(() -> callTool(someone, "who_am_i", "{}"), executor));
            }
            CompletableFuture.allOf(calls.toArray(CompletableFuture[]::new))
                    .get(Duration.ofSeconds(10).toSeconds(), TimeUnit.SECONDS);
            assertThat(calls).extracting(call -> call.join().at("/content/0/text").asString())
                    .allMatch(text -> text.contains("Assisted") || text.startsWith("503"))
                    .anyMatch(text -> text.contains("Assisted"));
        }
        tool(agent, "who_am_i", "{}");
    }

    private static String assistant(UUID id, String scope, String role) {
        return KEYCLOAK.token(id, "Assisted", claims -> claims.audience("ticketing-mcp").claim("scope", scope), role);
    }

    private void attach(UUID id) {
        get("/api/me", KEYCLOAK.token(id, "Assisted", "requester")).expectStatus().isOk();
        var name = UUID.randomUUID().toString();
        var entity = post("/api/entities", admin(), """
                {"nameFr": "%s", "nameAr": "%s", "nameEn": "%s"}""".formatted(name, name, name))
                .expectStatus().isCreated().expectBody(JsonNode.class).returnResult().getResponseBody().get("id").asString();
        put("/api/users/" + id + "/entity", admin(), "{\"entityId\": \"%s\"}".formatted(entity)).expectStatus().isOk();
    }

    private long createTicket() {
        return tool(requester, "create_ticket", """
                {"subject": "Pas de réseau", "description": "Depuis ce matin", "category": "OTHER", "priority": "NORMAL"}""")
                .get("number").asLong();
    }

    private static int version(JsonNode ticket) {
        return ticket.get("version").asInt();
    }

    private JsonNode tool(String token, String name, String arguments) {
        var result = callTool(token, name, arguments);
        assertThat(result.path("isError").asBoolean(false)).as(result.toString()).isFalse();
        return JSON.readTree(result.at("/content/0/text").asString());
    }

    private String error(String token, String name, String arguments) {
        var result = callTool(token, name, arguments);
        assertThat(result.path("isError").asBoolean(false)).as(result.toString()).isTrue();
        return result.at("/content/0/text").asString();
    }

    private JsonNode callTool(String token, String name, String arguments) {
        return message(token, "tools/call", "{\"name\": \"%s\", \"arguments\": %s}".formatted(name, arguments)).get("result");
    }

    private JsonNode message(String token, String method, String params) {
        return send(token, "{\"jsonrpc\": \"2.0\", \"id\": 1, \"method\": \"%s\", \"params\": %s}".formatted(method, params))
                .expectStatus().isOk().expectBody(JsonNode.class).returnResult().getResponseBody();
    }

    private ResponseSpec send(String token, String body) {
        return RestTestClient.bindToServer().baseUrl("http://localhost:" + port).build().post().uri("/mcp")
                .headers(headers -> {
                    if (token != null) {
                        headers.setBearerAuth(token);
                    }
                })
                .accept(MediaType.APPLICATION_JSON, MediaType.TEXT_EVENT_STREAM)
                .contentType(MediaType.APPLICATION_JSON).body(body).exchange();
    }
}
