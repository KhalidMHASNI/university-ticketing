package io.github.khalidmhasni.ticketing;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpMethod.DELETE;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

class ArticleTest extends ApiTest {

    private static final String VPN = """
            {"category": "NETWORK", "titleFr": "Accès à distance", "titleAr": "الولوج عن بعد", "titleEn": "Remote access",
             "bodyFr": "Texte\\n\\nfrançais", "bodyAr": "نص", "bodyEn": "Text", "published": true}""";

    @Test
    void theFirstArticlesAreThereForEverybody() {
        assertThat(titles("", requester())).containsSubsequence(
                "Demander l’installation d’un logiciel", "L’imprimante ne fonctionne pas", "Mot de passe oublié",
                "Que se passe-t-il après l’ouverture d’un ticket\u00a0?", "Reconnaître un courriel suspect",
                "Se connecter au Wi-Fi du campus");
    }

    @Test
    void theFirstArticlesCallTheStaffWhatTheAppCallsThem() {
        var body = get("/api/articles", requester()).expectStatus().isOk()
                .expectBody(String.class).returnResult().getResponseBody();

        assertThat(body).contains("المكلفين بمعالجة الطلبات").doesNotContain("العون ", "أعوان", "الأعوان");
    }

    @Test
    void onlyAdminsKnowAboutDrafts() {
        var word = UUID.randomUUID().toString();
        var draft = VPN.replace("Remote access", word);
        var path = "/api/articles/" + create(draft.replace("true", "false"));

        for (var token : List.of(requester(), agent())) {
            assertThat(titles("", token)).isNotEmpty().doesNotContain("Accès à distance");
            assertThat(titles(word, token)).isEmpty();
        }
        assertThat(titles(word, admin())).containsExactly("Accès à distance");

        put(path, admin(), withVersion(draft, 1)).expectStatus().isOk().expectBody().json(withVersion(draft, 2));
        assertThat(titles(word, requester())).containsExactly("Accès à distance");

        call(DELETE, path, admin(), null).expectStatus().isNoContent();
        assertThat(titles(word, admin())).isEmpty();
        expectProblem(call(DELETE, path, admin(), null), NOT_FOUND);
        expectProblem(put(path, admin(), draft), NOT_FOUND);
    }

    @ParameterizedTest
    @ValueSource(strings = {"titleFr", "titleAr", "titleEn", "bodyFr", "bodyAr", "bodyEn"})
    void searchIsLiteralAndIgnoresCase(String field) {
        var word = UUID.randomUUID().toString();
        var path = "/api/articles/" + create(
                VPN.replaceFirst("(\"" + field + "\": \")[^\"]*", "$1É 100%_\\\\\\\\ " + word));

        for (var found : List.of("é 100%_\\ " + word, word.toUpperCase())) {
            assertThat(titles(found, requester())).as(found).hasSize(1);
        }
        for (var other : List.of("% " + word, "_ " + word, "%" + word, "\\\\ " + word)) {
            assertThat(titles(other, requester())).as(other).isEmpty();
        }
        call(DELETE, path, admin(), null).expectStatus().isNoContent();
    }

    @Test
    void categoryNarrowsTheSearch() {
        assertThat(titles("imprimante&category=HARDWARE", requester())).containsExactly("L’imprimante ne fonctionne pas");
        assertThat(titles("imprimante&category=NETWORK", requester())).isEmpty();
    }

    @Test
    void invalidSearchIsRejected() {
        get("/api/articles?q=" + "x".repeat(100), requester()).expectStatus().isOk();
        for (var query : List.of("q=" + "x".repeat(101), "q=a\u0000b", "category=PRINTER")) {
            expectProblem(get("/api/articles?" + query, requester()), BAD_REQUEST);
        }
    }

    @ParameterizedTest
    @CsvSource({
            "\"NETWORK\",       \"PRINTER\"",
            "\"NETWORK\",       null",
            "true,              null",
            "Remote access,     ' '",
            "Remote access,     a\\u0000b",
            "نص,                ''",
    })
    void invalidArticleIsRejected(String valid, String invalid) {
        expectInvalid(VPN.replace(valid, invalid));
    }

    @Test
    void tooLongArticleIsRejected() {
        expectInvalid(VPN.replace("الولوج عن بعد", "x".repeat(151)));
        expectInvalid(VPN.replace("نص", "x".repeat(10001)));
    }

    private void expectInvalid(String body) {
        expectProblem(post("/api/articles", admin(), body), BAD_REQUEST);
        expectProblem(put("/api/articles/" + UUID.randomUUID(), admin(), body), BAD_REQUEST);
    }

    private String create(String body) {
        return post("/api/articles", admin(), body).expectStatus().isCreated()
                .expectBody(JsonNode.class).returnResult().getResponseBody().get("id").asString();
    }

    /** The French titles found; the text may be followed by other filters. */
    private List<String> titles(String text, String token) {
        return get("/api/articles?q=" + text, token).expectStatus().isOk()
                .expectBody(JsonNode.class).returnResult().getResponseBody().valueStream()
                .map(article -> article.get("titleFr").asString()).toList();
    }
}
