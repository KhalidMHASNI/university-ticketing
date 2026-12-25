package io.github.khalidmhasni.ticketing;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;

/** Search, filters, order, export and versions. Each test has its own entity. */
class TicketSearchTest extends ApiTest {

    @Autowired
    private JdbcClient jdbc;

    private final UUID agentId = UUID.randomUUID();
    private final String agent = KEYCLOAK.token(agentId, "Agent A", "agent");
    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Demandeur A", "requester");
    private UUID entity;

    @BeforeEach
    void signIn() {
        get("/api/me", agent).expectStatus().isOk();
        entity = attach(requesterId, requester);
    }

    @Test
    void searchTakesTheTextLiterallyAndIgnoresCaseAndAccents() {
        var percent = create("Remise de 50% sur l'ÉCOLE");
        var underscore = create("Fichier plan_b perdu");
        var backslash = create("Dossier C:\\temp");
        var arabic = create("الطابعة لا تعمل");
        var hamza = create("أعطال الشَّبكة");

        assertThat(search("50%")).containsExactly(percent);
        assertThat(search("%")).containsExactly(percent);
        assertThat(search("_")).containsExactly(underscore);
        assertThat(search("plan_B")).containsExactly(underscore);
        assertThat(search("planxb")).isEmpty();
        assertThat(search("\\")).containsExactly(backslash);
        assertThat(search("c:\\TEMP")).containsExactly(backslash);
        for (var school : List.of("école", "ecole", "ÉCOLE", "e\u0301cole")) {
            assertThat(search(school)).containsExactly(percent);
        }
        assertThat(search("' OR true --")).isEmpty();
        assertThat(search("طابعة")).containsExactly(arabic);
        assertThat(search("لا")).containsExactly(arabic);
        for (var faults : List.of("أعطال الشبكة", "اعطال الشبكة")) {
            assertThat(search(faults)).containsExactly(hamza);
        }
        assertThat(search("  ")).hasSize(5);
        assertThat(search(String.valueOf(arabic))).containsExactly(arabic);
    }

    @Test
    void searchReadsDescriptionsAndMessagesButNeverTellsARequesterAboutNotes() {
        var ticket = create("Imprimante");
        jdbc.sql("UPDATE ticket SET description = 'Bâtiment Ouest' WHERE number = ?").param(ticket).update();
        say(ticket, "Voici le numéro de SÉRIE", false);
        say(ticket, "Matériel volé", true);

        for (var token : List.of(requester, agent)) {
            assertThat(numbers("q=bâtiment ouest", token)).containsExactly(ticket);
            assertThat(numbers("q=série", token)).containsExactly(ticket);
        }
        assertThat(numbers("q=volé", agent)).containsExactly(ticket);
        assertThat(list("q=volé", requester).get("totalItems").asLong()).isZero();
        assertThat(numbers("q=volé", requester)).isEmpty();
    }

    @Test
    void eachWordIsFoundOnItsOwnAndSpeltTheWayPeopleType() {
        var cable = create("Câble réseau coupé");
        var printer = create("الطابعة معطلة في المستشفى");
        var wifi = create("Wi-Fi de l’amphi");
        say(cable, "Bâtiment Ouest", false);

        for (var words : List.of("reseau cable", "cable reseau", "OUEST  réseau", "coup ouest câble")) {
            assertThat(numbers("q=" + words, requester)).as(words).containsExactly(cable);
        }
        assertThat(search("cable amphi")).isEmpty();
        for (var words : List.of("الطابعه", "معطله الطابعه", "المستشفي")) {
            assertThat(search(words)).as(words).containsExactly(printer);
        }
        for (var words : List.of("wifi", "wi-fi", "WIFI l'amphi", "wi\u2011fi")) {
            assertThat(search(words)).as(words).containsExactly(wifi);
        }
    }

    @Test
    void findsTheTicketsOfAPersonAndOfAnEntity() {
        var ticket = create("Écran noir");
        set("entity", "name_fr = 'Unité Nord-Est', name_ar = 'وحدة الدراسة'", "id = '%s'".formatted(entity));

        for (var words : List.of("demandeur", "écran Demandeur", "nordest ecran", "الدراسه", "unite demandeur noir")) {
            assertThat(search(words)).as(words).containsExactly(ticket);
        }
        assertThat(search("demandeur clavier")).isEmpty();

        var strangerId = UUID.randomUUID();
        var stranger = KEYCLOAK.token(strangerId, "Demandeur B", "requester");
        attach(strangerId, stranger);
        for (var words : List.of("demandeur", "nord-est", "écran demandeur")) {
            assertThat(numbers("q=" + words, stranger)).as(words).isEmpty();
        }
    }

    @Test
    void aSecondWordTellsARequesterNothingAboutNotesEither() {
        var ticket = create("Imprimante");
        say(ticket, "Matériel volé", true);

        for (var words : List.of("imprimante volé", "volé demandeur", "matériel volé")) {
            assertThat(numbers("q=" + words, agent)).as(words).containsExactly(ticket);
            assertThat(numbers("q=" + words, requester)).as(words).isEmpty();
        }
    }

    @Test
    void requesterOnlySearchesTheirEntity() {
        create("Imprimante");
        var strangerId = UUID.randomUUID();
        var stranger = KEYCLOAK.token(strangerId, "Demandeur B", "requester");
        assertThat(numbers("q=imprimante", stranger)).isEmpty();
        attach(strangerId, stranger);

        for (var query : List.of("q=imprimante", "assignee=none", "mine=true", "sort=DUE", "entityId=" + entity)) {
            assertThat(json("/api/tickets?" + query, stranger).get("totalItems").asLong()).as(query).isZero();
        }
    }

    @Test
    void filtersCombine() {
        var first = create("Un");
        var second = create("Deux");
        set(first, "priority = 'URGENT', category = 'NETWORK', assignee_id = '%s'".formatted(agentId));
        var colleagueId = UUID.randomUUID();
        var colleague = KEYCLOAK.token(colleagueId, "Demandeur B", "requester");
        attach(colleagueId, colleague);
        set("app_user", "entity_id = '%s'".formatted(entity), "id = '%s'".formatted(colleagueId));
        set(second, "requester_id = '%s'".formatted(colleagueId));

        assertThat(numbers("priority=URGENT", agent)).containsExactly(first);
        assertThat(numbers("category=NETWORK", agent)).containsExactly(first);
        assertThat(numbers("category=NETWORK&priority=LOW", agent)).isEmpty();
        assertThat(numbers("assignee=me", agent)).containsExactly(first);
        assertThat(numbers("assignee=" + agentId, agent)).containsExactly(first);
        assertThat(numbers("assignee=none", agent)).containsExactly(second);
        assertThat(numbers("assignee=" + UUID.randomUUID(), agent)).isEmpty();
        assertThat(numbers("mine=true", requester)).containsExactly(first);
        assertThat(numbers("mine=true", colleague)).containsExactly(second);
        assertThat(numbers("mine=true", agent)).isEmpty();
        // Ignored for a requester, and empty form fields for everyone
        assertThat(numbers("assignee=none", requester)).containsExactly(second, first);
        assertThat(numbers("q=&priority=&category=&assignee=&mine=&overdue=&sort=&status=", agent))
                .containsExactly(second, first);
    }

    @Test
    void overdueNeedsAPassedDateAndWorkToDo() {
        var late = create("En retard");
        var waiting = create("En attente");
        create("À venir");
        set(late, "due_at = now() - interval '1 minute', status = 'IN_PROGRESS'");
        set(waiting, "due_at = now() - interval '1 minute', status = 'WAITING'");

        assertThat(numbers("overdue=true", requester)).containsExactly(late);
        assertThat(numbers("overdue=false", requester)).hasSize(3);
    }

    @Test
    void sortsInTheFourOrders() {
        var a = create("A");
        var b = create("B");
        var c = create("C");
        set(a, "priority = 'LOW', created_at = '2025-01-03', updated_at = '2025-02-01', due_at = '2025-03-03'");
        set(b, "priority = 'URGENT', created_at = '2025-01-02', updated_at = '2025-02-02', due_at = '2025-03-02'");
        set(c, "priority = 'HIGH', created_at = '2025-01-01', updated_at = '2025-02-03', due_at = '2025-03-01'");

        assertThat(numbers("sort=UPDATED", agent)).containsExactly(c, b, a);
        assertThat(numbers("sort=CREATED", agent)).containsExactly(a, b, c);
        assertThat(numbers("sort=DUE", agent)).containsExactly(c, b, a);
        assertThat(numbers("sort=PRIORITY", agent)).containsExactly(b, c, a);
    }

    @ParameterizedTest
    @ValueSource(strings = {"priority=TOP", "category=PRINTER", "assignee=you", "assignee=1-1-1-1-1", "mine=perhaps",
            "overdue=2", "sort=number", "sort=UPDATED;DROP", "status=OPEN", "entityId=abc", "q=\u0000", "q=a\u0000b"})
    void badValuesAreRejected(String query) {
        expectProblem(get("/api/tickets?" + query, agent), BAD_REQUEST);
        expectProblem(get("/api/tickets/export?" + query, agent), BAD_REQUEST);
        expectProblem(get("/api/tickets?" + query, requester), BAD_REQUEST);
    }

    @Test
    void searchTextHasALimit() {
        get("/api/tickets?q=" + "é".repeat(100), agent).expectStatus().isOk();
        expectProblem(get("/api/tickets?q=" + "é".repeat(101), agent), BAD_REQUEST);
    }

    @Test
    void exportIsASafeSpreadsheet() {
        var formula = create("=1+1");
        var quoted = create("Écran \"4K\"; noir\nالطابعة");
        // In a spreadsheet that cuts at commas, the second part would be a cell of its own
        var hidden = create("a,=1+1");
        set(formula, "created_at = '2025-12-23 12:00Z', updated_at = '2025-03-10 12:00Z', due_at = '2025-12-24 12:00Z'");

        var response = get("/api/tickets/export?sort=CREATED&entityId=" + entity, agent);
        response.expectStatus().isOk()
                .expectHeader().valueEquals("Content-Type", "text/csv;charset=UTF-8")
                .expectHeader().valueMatches("Content-Disposition",
                        "attachment; filename=\"tickets-\\d{4}-\\d{2}-\\d{2}\\.csv\"");
        var csv = response.expectBody(String.class).returnResult().getResponseBody();

        assertThat(csv).startsWith("\uFEFFnumber;status;priority;category;subject;entityFr;entityAr;entityEn;"
                + "requester;assignee;createdAt;updatedAt;dueAt;resolvedAt;serviceFr;serviceAr;serviceEn;mainNumber;neededOn\r\n");
        assertThat(csv).contains("\"%d\";\"NEW\";\"LOW\";\"OTHER\";\"Écran \"\"4K\"\"; noir\nالطابعة\";\"Test\""
                .formatted(quoted));
        assertThat(csv).contains("\"%d\";\"NEW\";\"LOW\";\"OTHER\";\"a,'=1+1\"".formatted(hidden));
        // Morocco is one hour ahead, except during Ramadan
        assertThat(csv).endsWith(("\"%d\";\"NEW\";\"LOW\";\"OTHER\";\"'=1+1\";\"Test\";\"Test\";\"Test\";\"Demandeur A\";;"
                + "\"2025-12-23 13:00\";\"2025-03-10 12:00\";\"2025-12-24 13:00\";;;;;;\r\n").formatted(formula));
        assertThat(csv.indexOf("\"" + quoted)).isLessThan(csv.indexOf("\"" + formula));
    }

    @ParameterizedTest
    @ValueSource(strings = {"=", "+", "-", "@", "\t", "\r"})
    void exportNeutralisesEveryFormulaCharacter(String start) {
        create(start + "x");
        assertThat(export("")).contains("\"'" + start + "x\"");
    }

    @Test
    void exportUsesTheFiltersAndStopsAtTenThousandRows() {
        jdbc.sql("""
                        INSERT INTO ticket (entity_id, requester_id, category, priority, subject, description, due_at)
                        SELECT ?, ?, 'OTHER', 'LOW', 'Lot', 'Lot', now() FROM generate_series(1, 10001)
                        """).params(entity, requesterId).update();
        var one = create("Imprimante");

        assertThat(export("").lines()).hasSize(1 + 10_000);
        assertThat(export("&q=imprimante").lines().skip(1)).singleElement().asString().startsWith("\"" + one + "\"");
    }

    @Test
    void versionRisesWithStatusAndAssigneeOnly() {
        var ticket = create("Imprimante");
        assertThat(version(ticket)).isEqualTo(1);

        say(ticket, "Note", true);
        assertThat(version(ticket)).isEqualTo(1);

        change(ticket, "status", "\"status\": \"IN_PROGRESS\", \"version\": 1").expectStatus().isOk();
        assertThat(version(ticket)).isEqualTo(2);
        var assign = "\"assigneeId\": \"%s\"".formatted(agentId);
        change(ticket, "assignee", assign + ", \"version\": 2").expectStatus().isOk();
        assertThat(version(ticket)).isEqualTo(3);
        // It has an agent and is in progress: this reply changes neither
        say(ticket, "Réponse", false);
        assertThat(version(ticket)).isEqualTo(3);
        change(ticket, "assignee", assign).expectStatus().isOk();
        assertThat(version(ticket)).isEqualTo(3);
        set(ticket, "category = 'NETWORK'");
        set(ticket, "priority = 'URGENT'");
        set(ticket, "due_at = now(), subject = 'Autre'");
        assertThat(version(ticket)).isEqualTo(5);
    }

    @Test
    void changeBasedOnAnOldVersionIsRefused() {
        var ticket = create("Imprimante");
        change(ticket, "status", "\"status\": \"IN_PROGRESS\"").expectStatus().isOk();
        var before = json("/api/tickets/" + ticket, agent);

        for (var version : List.of(1, 3)) {
            expectProblem(change(ticket, "status", "\"status\": \"WAITING\", \"version\": " + version), CONFLICT);
            expectProblem(change(ticket, "assignee", "\"assigneeId\": \"%s\", \"version\": %d"
                    .formatted(agentId, version)), CONFLICT);
            expectProblem(change(ticket, "classification", "\"category\": \"NETWORK\", \"priority\": \"LOW\", \"version\": "
                    + version), CONFLICT);
        }
        assertThat(json("/api/tickets/" + ticket, agent)).isEqualTo(before);
        change(ticket, "status", "\"status\": \"WAITING\", \"version\": null").expectStatus().isOk();
    }

    private UUID attach(UUID user, String token) {
        get("/api/me", token).expectStatus().isOk();
        var entity = jdbc.sql("INSERT INTO entity (name_fr, name_ar, name_en) VALUES ('Test', 'Test', 'Test') RETURNING id")
                .query(UUID.class).single();
        set("app_user", "entity_id = '%s'".formatted(entity), "id = '%s'".formatted(user));
        return entity;
    }

    private long create(String subject) {
        return jdbc.sql("""
                        INSERT INTO ticket (entity_id, requester_id, category, priority, subject, description, due_at)
                        VALUES (?, ?, 'OTHER', 'LOW', ?, 'Bonjour', now() + interval '1 day') RETURNING number
                        """).params(entity, requesterId, subject).query(Long.class).single();
    }

    private void set(long ticket, String values) {
        set("ticket", values, "number = " + ticket);
    }

    private void set(String table, String values, String where) {
        jdbc.sql("UPDATE %s SET %s WHERE %s".formatted(table, values, where)).update();
    }

    private void say(long ticket, String text, boolean internal) {
        post("/api/tickets/%d/messages".formatted(ticket), agent,
                "{\"body\": \"%s\", \"internal\": %s}".formatted(text, internal)).expectStatus().isOk();
    }

    private ResponseSpec change(long ticket, String field, String values) {
        return put("/api/tickets/%d/%s".formatted(ticket, field), agent, "{" + values + "}");
    }

    private int version(long ticket) {
        return json("/api/tickets/" + ticket, requester).get("version").asInt();
    }

    private String export(String query) {
        return get("/api/tickets/export?entityId=" + entity + query, agent).expectStatus().isOk()
                .expectBody(String.class).returnResult().getResponseBody();
    }

    private List<Long> search(String text) {
        return numbers("q=" + text, agent);
    }

    private List<Long> numbers(String query, String token) {
        return list(query, token).get("items").valueStream().map(ticket -> ticket.get("number").asLong()).toList();
    }

    /** The other tests' tickets are left out by the entity, which is ignored for requesters. */
    private JsonNode list(String query, String token) {
        return json("/api/tickets?entityId=" + entity + "&" + query, token);
    }

    private JsonNode json(String path, String token) {
        return get(path, token).expectStatus().isOk().expectBody(JsonNode.class).returnResult().getResponseBody();
    }
}
