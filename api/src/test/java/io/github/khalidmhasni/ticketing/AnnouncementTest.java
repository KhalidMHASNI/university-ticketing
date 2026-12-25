package io.github.khalidmhasni.ticketing;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpMethod.DELETE;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/** Each test marks its announcements, because those of the other tests are in the same list. */
class AnnouncementTest extends ApiTest {

    private final OffsetDateTime now = OffsetDateTime.now();
    private final String mark = UUID.randomUUID().toString();

    @Test
    void everybodySeesThoseShownNowMostSeriousFirst() {
        create("INFO", "older", now.minusHours(2), null);
        create("INFO", "newer", now.minusHours(1), now.plusHours(1));
        create("OUTAGE", "outage", now.minusDays(9), null);
        create("WARNING", "warning", now.minusDays(1), null);
        create("OUTAGE", "over", now.minusHours(2), now.minusHours(1));
        create("OUTAGE", "planned", now.plusHours(1), null);

        for (var token : List.of(requester(), agent(), admin())) {
            assertThat(shown("", token)).containsExactly("outage", "warning", "newer", "older");
        }
        for (var token : List.of(requester(), agent())) {
            assertThat(shown("?all=true", token)).containsExactly("outage", "warning", "newer", "older");
        }
        assertThat(shown("?all=true", admin()))
                .containsExactly("planned", "over", "outage", "warning", "newer", "older");
    }

    @Test
    void adminChangesAndDeletesAnAnnouncement() {
        var path = "/api/announcements/" + create("INFO", "text", now.minusHours(1), null);

        put(path, admin(), withVersion(
                body("OUTAGE", "changed", "2026-01-01T10:00:00+01:00", "\"2026-01-01T12:00:00+01:00\""), 1))
                .expectStatus().isOk().expectBody()
                .jsonPath("$.level").isEqualTo("OUTAGE")
                .jsonPath("$.textAr").isEqualTo("نص")
                .jsonPath("$.startsAt").isEqualTo("2026-01-01T09:00:00Z")
                .jsonPath("$.endsAt").isEqualTo("2026-01-01T11:00:00Z");

        call(DELETE, path, admin(), null).expectStatus().isNoContent();
        expectProblem(call(DELETE, path, admin(), null), NOT_FOUND);
        expectProblem(put(path, admin(), body("INFO", "text", now.toString(), "null")), NOT_FOUND);
    }

    @ParameterizedTest
    @CsvSource({
            "INFO,   text,      2026-01-01T10:00:00Z,      \"2026-01-01T10:00:00Z\"",
            "INFO,   text,      2026-01-01T10:00:00Z,      \"2026-01-01T09:59:59Z\"",
            "INFO,   text,      2026-01-01T10:00:00Z,      \"\"",
            "INFO,   text,      2026-01-01T10:00:00Z,      \"+20266-01-01T10:00:00Z\"",
            "INFO,   text,      +20266-01-01T10:00:00Z,    null",
            "INFO,   text,      -999999999-01-01T00:00:00+18:00, null",
            "INFO,   text,      2026-01-01T10:00:00,       null",
            "INFO,   text,      '',                        null",
            "INFO,   ' ',       2026-01-01T10:00:00Z,      null",
            "INFO,   a\\u0000b, 2026-01-01T10:00:00Z,      null",
            "SEVERE, text,      2026-01-01T10:00:00Z,      null",
    })
    void invalidAnnouncementIsRejected(String level, String text, String startsAt, String endsAt) {
        expectInvalid(body(level, text, startsAt, endsAt));
    }

    @Test
    void missingOrTooLongFieldIsRejected() {
        var valid = body("INFO", "text", now.toString(), "null");
        expectInvalid(valid.replace("\"endsAt\"", "\"end\""));
        expectInvalid(valid.replace("\"level\"", "\"severity\""));
        expectInvalid(valid.replace("نص", "x".repeat(501)));
    }

    private void expectInvalid(String body) {
        expectProblem(post("/api/announcements", admin(), body), BAD_REQUEST);
        expectProblem(put("/api/announcements/" + create("INFO", "text", now, null), admin(), body), BAD_REQUEST);
    }

    private String create(String level, String text, OffsetDateTime startsAt, OffsetDateTime endsAt) {
        var end = endsAt == null ? "null" : "\"%s\"".formatted(endsAt);
        return post("/api/announcements", admin(), body(level, mark + text, startsAt.toString(), end))
                .expectStatus().isCreated().expectBody(JsonNode.class).returnResult().getResponseBody()
                .get("id").asString();
    }

    private Stream<String> shown(String query, String token) {
        return get("/api/announcements" + query, token).expectStatus().isOk()
                .expectBody(JsonNode.class).returnResult().getResponseBody().valueStream()
                .map(announcement -> announcement.get("textFr").asString())
                .filter(text -> text.startsWith(mark))
                .map(text -> text.substring(mark.length()));
    }

    private static String body(String level, String text, String startsAt, String endsAt) {
        return """
                {"level": "%s", "textFr": "%s", "textAr": "نص", "textEn": "text", "startsAt": "%s", "endsAt": %s}"""
                .formatted(level, text, startsAt, endsAt);
    }
}
