package io.github.khalidmhasni.ticketing;

import java.util.concurrent.CompletableFuture;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;

/** Two administrators who edit the same thing: the second one is told instead of overwriting the first. */
class VersionTest extends ApiTest {

    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            entities      | {"nameFr": "first", "nameAr": "a", "nameEn": "a"}
            templates     | {"title": "first", "body": "b"}
            announcements | {"level": "INFO", "textFr": "first", "textAr": "a", "textEn": "a", "startsAt": "2020-01-01T00:00:00Z", "endsAt": "2020-01-02T00:00:00Z"}
            articles      | {"category": "OTHER", "titleFr": "first", "titleAr": "a", "titleEn": "a", "bodyFr": "a", "bodyAr": "a", "bodyEn": "a", "published": false}
            services      | {"nameFr": "first", "nameAr": "a", "nameEn": "a", "descriptionFr": "a", "descriptionAr": "a", "descriptionEn": "a", "hintFr": "a", "hintAr": "a", "hintEn": "a", "category": "OTHER", "priority": "LOW", "icon": "OTHER", "position": 1000, "active": false}
            """)
    void changeOfAnOldVersionIsRefused(String kind, String body) {
        // Whatever version a new one claims to have, it is the first
        var created = json(post("/api/" + kind, admin(), withVersion(body, 7)).expectStatus().isCreated());
        assertThat(created.get("version").asInt()).isEqualTo(1);
        var id = created.get("id").asString();
        var path = "/api/" + kind + "/" + id;
        var changed = body.replace("first", "changed");

        expectProblem(put(path, admin(), changed), BAD_REQUEST);
        assertThat(json(put(path, admin(), withVersion(changed, 1)).expectStatus().isOk()).get("version").asInt())
                .isEqualTo(2);
        expectProblem(put(path, admin(), withVersion(body, 1)), CONFLICT);

        var listed = json(get("/api/" + kind + (kind.matches("services|announcements") ? "?all=true" : ""), admin()))
                .valueStream().filter(one -> one.get("id").asString().equals(id)).findFirst().orElseThrow();
        assertThat(listed.get("version").asInt()).isEqualTo(2);
        assertThat(listed.toString()).contains("changed");
    }

    @Test
    void twoAdministratorsWhoSetTheHoursAtTheSameTimeDoNotOverwriteEachOther() {
        var before = json(get("/api/settings/sla", admin()));
        var again = Stream.generate(() -> CompletableFuture.supplyAsync(
                () -> put("/api/settings/sla", admin(), before.toString()))).limit(6).toList();

        assertThat(again.stream().map(CompletableFuture::join).map(VersionTest::status)).containsOnlyOnce(200)
                .filteredOn(status -> status != 200).hasSize(5).containsOnly(409);
        assertThat(json(get("/api/settings/sla", admin())).get("version").asInt())
                .isEqualTo(before.get("version").asInt() + 1);
    }

    private static int status(ResponseSpec response) {
        return response.returnResult(Void.class).getStatus().value();
    }

    private static JsonNode json(ResponseSpec response) {
        return response.expectBody(JsonNode.class).returnResult().getResponseBody();
    }
}
