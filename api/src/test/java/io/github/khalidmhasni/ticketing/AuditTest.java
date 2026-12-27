package io.github.khalidmhasni.ticketing;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.INTERNAL_SERVER_ERROR;
import static org.springframework.http.HttpStatus.NOT_FOUND;

class AuditTest extends ApiTest {

    private static final String NAMES = """
            {"nameFr": "%1$s", "nameAr": "%1$s", "nameEn": "%1$s"}""";

    @Autowired
    private JdbcClient jdbc;

    @Test
    void adminOnlyChangesAreListedNewestFirst() {
        var adminId = UUID.randomUUID();
        var admin = KEYCLOAK.token(adminId, "Administrateur A", "admin");
        var userId = UUID.randomUUID();
        get("/api/me", KEYCLOAK.token(userId, "Demandeur B", "requester")).expectStatus().isOk();

        post("/api/entities", admin, NAMES.formatted("Audited")).expectStatus().isCreated();
        put("/api/users/%s/entity?secret=1".formatted(userId), admin, "{\"entityId\": null}").expectStatus().isOk();

        get("/api/audit", admin).expectStatus().isOk().expectBody()
                .jsonPath("$.items[0].method").isEqualTo("PUT")
                .jsonPath("$.items[0].path").isEqualTo("/api/users/%s/entity".formatted(userId))
                .jsonPath("$.items[0].actor.id").isEqualTo(adminId.toString())
                .jsonPath("$.items[0].actor.name").isEqualTo("Administrateur A")
                .jsonPath("$.items[0].at").exists()
                .jsonPath("$.items[1].method").isEqualTo("POST")
                .jsonPath("$.items[1].path").isEqualTo("/api/entities")
                .jsonPath("$.page").isEqualTo(0);
        get("/api/audit?page=100000", admin).expectStatus().isOk().expectBody().jsonPath("$.items").isEmpty();
        expectProblem(get("/api/audit?page=-1", admin), BAD_REQUEST);
    }

    /** Nothing in these features asks for it: the rules in SecurityConfig decide. */
    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            /api/templates     | {"title": "t", "body": "b"}
            /api/announcements | {"level": "INFO", "textFr": "a", "textAr": "a", "textEn": "a", "startsAt": "2020-01-01T00:00:00Z", "endsAt": "2020-01-02T00:00:00Z"}
            /api/articles      | {"category": "OTHER", "titleFr": "a", "titleAr": "a", "titleEn": "a", "bodyFr": "a", "bodyAr": "a", "bodyEn": "a", "published": false}
            /api/services      | {"nameFr": "a", "nameAr": "a", "nameEn": "a", "descriptionFr": "a", "descriptionAr": "a", "descriptionEn": "a", "hintFr": "a", "hintAr": "a", "hintEn": "a", "category": "OTHER", "priority": "LOW", "icon": "OTHER", "position": 1000, "active": false}
            """)
    void changesOfEveryFeatureAreRecorded(String path, String body) {
        var before = countEntries();

        post(path, admin(), body).expectStatus().isCreated();

        assertThat(countEntries()).isEqualTo(before + 1);
        get("/api/audit", admin()).expectBody()
                .jsonPath("$.items[0].method").isEqualTo("POST")
                .jsonPath("$.items[0].path").isEqualTo(path);
    }

    @Test
    void failuresReadsAndEverydayWorkAreNotRecorded() {
        var before = countEntries();

        expectProblem(post("/api/entities", admin(), "{}"), BAD_REQUEST);
        expectProblem(put("/api/entities/" + UUID.randomUUID(), admin(), NAMES.formatted("X")), NOT_FOUND);
        expectProblem(post("/api/entities", agent(), NAMES.formatted("X")), FORBIDDEN);
        get("/api/users", admin()).expectStatus().isOk();
        expectProblem(put("/api/tickets/0/status", admin(), "{\"status\": \"CLOSED\"}"), NOT_FOUND);
        var requester = attachedRequester();
        var afterAttaching = countEntries();
        post("/api/tickets", requester, """
                {"category": "OTHER", "priority": "LOW", "subject": "s", "description": "d"}""").expectStatus().isCreated();

        assertThat(afterAttaching).isEqualTo(before + 1);
        assertThat(countEntries()).isEqualTo(afterAttaching);
    }

    @Test
    void exportIsRecordedWithItsFiltersButNotWithWhatWasSearchedFor() {
        var agentId = UUID.randomUUID();

        get("/api/tickets/export?status=NEW&q=Demandeur&sort=DUE", KEYCLOAK.token(agentId, "Agent A", "agent"))
                .expectStatus().isOk();

        get("/api/audit", admin()).expectBody()
                .jsonPath("$.items[0].actor.id").isEqualTo(agentId.toString())
                .jsonPath("$.items[0].method").isEqualTo("GET")
                .jsonPath("$.items[0].path").isEqualTo("/api/tickets/export?status=NEW&sort=DUE");
        var before = countEntries();
        expectProblem(get("/api/tickets/export", requester()), FORBIDDEN);
        assertThat(countEntries()).isEqualTo(before);
    }

    @Test
    void changeIsUndoneWhenItCannotBeRecorded() {
        var name = "Unrecorded " + UUID.randomUUID();
        OWNER.sql("ALTER TABLE audit_log RENAME TO audit_log_away").update();
        try {
            expectProblem(post("/api/entities", admin(), NAMES.formatted(name)), INTERNAL_SERVER_ERROR);
        } finally {
            OWNER.sql("ALTER TABLE audit_log_away RENAME TO audit_log").update();
        }
        assertThat(jdbc.sql("SELECT count(*) FROM entity WHERE name_fr = ?").param(name).query(Long.class).single())
                .isZero();
    }

    @Test
    void entriesCannotBeChanged() {
        for (var change : new String[] {"UPDATE audit_log SET actor_name = 'x'", "DELETE FROM audit_log", "TRUNCATE audit_log"}) {
            assertThatThrownBy(() -> OWNER.sql(change).update())
                    .isInstanceOf(DataAccessException.class).hasMessageContaining("append-only");
        }
    }

    /** Whoever takes over the application still cannot switch the protection off. */
    @Test
    void applicationCannotChangeTheTables() {
        for (var change : new String[] {"DROP TRIGGER audit_log_append_only ON audit_log", "DROP TABLE audit_log",
                "ALTER TABLE audit_log DISABLE TRIGGER ALL", "TRUNCATE audit_log", "CREATE TABLE more (id int)",
                "CREATE OR REPLACE FUNCTION refuse_audit_change() RETURNS trigger LANGUAGE sql AS 'SELECT 1'"}) {
            assertThatThrownBy(() -> jdbc.sql(change).update()).as(change)
                    .rootCause().hasMessageMatching("(?s).*(must be owner|permission denied).*");
        }
    }

    @Test
    void whoOpenedATicketOrAFileIsRecordedOnceAnHour() {
        var requester = attachedRequester();
        var created = post("/api/tickets", requester, """
                {"category": "OTHER", "priority": "LOW", "subject": "s", "description": "d"}""")
                .returnResult(JsonNode.class).getResponseBody();
        var ticket = "/api/tickets/" + created.get("number").asLong();
        var file = jdbc.sql("""
                        INSERT INTO attachment (ticket_number, author_id, file_name, content_type, internal, content)
                        SELECT number, requester_id, 'a.txt', 'text/plain', false, 'x' FROM ticket WHERE number = ?
                        RETURNING id""").param(created.get("number").asLong()).query(UUID.class).single();
        var agentId = UUID.randomUUID();
        var agent = KEYCLOAK.token(agentId, "Agent A", "agent");
        var changes = countEntries();

        for (int i = 0; i < 3; i++) {
            get(ticket, agent).expectStatus().isOk();
            get(ticket + "/attachments/" + file, agent).expectStatus().isOk();
        }
        expectProblem(get(ticket, requester()), NOT_FOUND);

        var reads = "/api/audit/reads?ticket=" + created.get("number").asLong();
        get(reads, admin()).expectStatus().isOk().expectBody()
                .jsonPath("$.totalItems").isEqualTo(2)
                .jsonPath("$.items[0].path").isEqualTo(ticket + "/attachments/" + file)
                .jsonPath("$.items[1].path").isEqualTo(ticket)
                .jsonPath("$.items[1].method").isEqualTo("GET")
                .jsonPath("$.items[1].actor.id").isEqualTo(agentId.toString());
        get("/api/audit/reads", admin()).expectBody().jsonPath("$.items[0].path").isEqualTo(ticket + "/attachments/" + file);
        assertThat(countEntries()).isEqualTo(changes);
        expectProblem(get(reads, agent), FORBIDDEN);
        expectProblem(get(reads, requester), FORBIDDEN);
    }

    private String attachedRequester() {
        var id = UUID.randomUUID();
        var token = KEYCLOAK.token(id, "Demandeur B", "requester");
        get("/api/me", token).expectStatus().isOk();
        var entity = jdbc.sql("SELECT id FROM entity LIMIT 1").query(UUID.class).single();
        put("/api/users/%s/entity".formatted(id), admin(), "{\"entityId\": \"%s\"}".formatted(entity)).expectStatus().isOk();
        return token;
    }

    private long countEntries() {
        return jdbc.sql("SELECT count(*) FROM audit_log WHERE ticket_number IS NULL").query(Long.class).single();
    }
}
