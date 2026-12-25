package io.github.khalidmhasni.ticketing;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpMethod.DELETE;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

class ArticleProposalTest extends ApiTest {

    private static final String CLEAN = """
            {"language": "fr", "title": "Imprimante hors ligne", "body": "Redémarrez-la, puis appelez le 0537000000."}""";
    private static final String ARTICLE = """
            {"category": "HARDWARE", "titleFr": "A", "titleAr": "ب", "titleEn": "C",
             "bodyFr": "A", "bodyAr": "ب", "bodyEn": "C", "published": true}""";

    private final String agent = agent();
    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Zoé Demandeuse", "requester");
    private long number;

    @BeforeEach
    void openTicket() {
        var name = UUID.randomUUID().toString();
        var entity = json(post("/api/entities", admin(),
                "{\"nameFr\": \"%s\", \"nameAr\": \"%s\", \"nameEn\": \"%s\"}".formatted(name, name, name)));
        get("/api/me", requester).expectStatus().isOk();
        put("/api/users/" + requesterId + "/entity", admin(), "{\"entityId\": " + entity.get("id") + "}")
                .expectStatus().isOk();
        number = json(post("/api/tickets", requester, """
                {"category": "HARDWARE", "priority": "NORMAL", "subject": "Imprimante de Zoé Demandeuse",
                 "description": "Rappelez-moi au 06 12 34 56 78 ou zoe@example.org, poste 4321. Erreur 1234."}"""))
                .get("number").asLong();
    }

    @Test
    void theDraftHasThePublicAnswersWithoutWhatIsPersonal() {
        reply("Bonjour Zoe DEMANDEUSE, votre ticket n° %d est pris en charge.".formatted(number), false);
        reply("Une note secrète", true);
        reply("Nous vous appelons au 0612345678, zoe@example.org, poste 4321. Erreur 1234 : redémarrez. "
                + "Sinon le 0537000000.", false);

        var draft = json(get(path("article-draft"), agent));

        assertThat(draft.get("title").asString()).isEqualTo("Imprimante de …");
        assertThat(draft.get("answers").valueStream().map(answer -> answer.get("text").asString())).containsExactly(
                "Nous vous appelons au …, …, poste …. Erreur 1234 : redémarrez. Sinon le 0537000000.",
                "Bonjour …, votre ticket … est pris en charge.");
    }

    @ParameterizedTest
    @ValueSource(strings = {"Merci à zoé.", "Le 06.12.34.56.78", "Au +212 612-345678", "Écrire à ZOE@example.org", "Au poste 4321"})
    void aTextWithSomethingPersonalIsRefused(String text) {
        resolve();

        expectProblem(propose(CLEAN.replace("Redémarrez-la", text)), BAD_REQUEST);
        expectProblem(propose(CLEAN.replace("Imprimante hors ligne", text)), BAD_REQUEST);
        propose(CLEAN).expectStatus().isNoContent();
    }

    @Test
    void aProposalBecomesAnArticleOnce() {
        expectProblem(propose(CLEAN), CONFLICT);
        resolve();
        propose(CLEAN).expectStatus().isNoContent();
        expectProblem(propose(CLEAN), CONFLICT);
        assertThat(json(get(path("article-draft"), agent)).get("proposed").asBoolean()).isTrue();

        var proposal = proposal();
        assertThat(proposal.get("category").asString()).isEqualTo("HARDWARE");
        assertThat(proposal.get("proposedBy").get("name").asString()).isEqualTo("Test Agent");

        var path = "/api/articles?proposal=" + proposal.get("id").asString();
        expectProblem(post(path, admin(), ARTICLE.replace("\"A\"", "\" \"")), BAD_REQUEST);
        assertThat(proposal()).isNotNull();
        post(path, admin(), ARTICLE).expectStatus().isCreated();
        assertThat(proposal()).isNull();
        expectProblem(post(path, admin(), ARTICLE), CONFLICT);
    }

    @Test
    void anAdminMayRefuseAProposal() {
        resolve();
        propose(CLEAN).expectStatus().isNoContent();
        var path = "/api/article-proposals/" + proposal().get("id").asString();

        call(DELETE, path, admin(), null).expectStatus().isNoContent();
        expectProblem(call(DELETE, path, admin(), null), NOT_FOUND);
        propose(CLEAN).expectStatus().isNoContent();
    }

    @Test
    void everybodyJudgesAnArticleOnce() {
        var article = json(post("/api/articles", admin(), ARTICLE)).get("id").asString();
        var path = "/api/articles/" + article + "/feedback";

        for (var opinion : List.of("true", "false")) {
            put(path, requester, "{\"helpful\": " + opinion + "}").expectStatus().isNoContent();
        }
        put(path, agent, "{\"helpful\": true}").expectStatus().isNoContent();
        expectProblem(put(path, agent, "{\"helpful\": null}"), BAD_REQUEST);

        var counted = json(get("/api/article-feedback", admin())).valueStream()
                .filter(entry -> entry.get("articleId").asString().equals(article)).findFirst().orElseThrow();
        assertThat(counted.get("helpful").asInt()).isEqualTo(1);
        assertThat(counted.get("notHelpful").asInt()).isEqualTo(1);
        assertThat(counted.propertyNames()).containsExactlyInAnyOrder("articleId", "helpful", "notHelpful");

        put("/api/articles/" + article, admin(), withVersion(ARTICLE.replace("true", "false"), 1)).expectStatus().isOk();
        expectProblem(put(path, requester, "{\"helpful\": true}"), NOT_FOUND);
        call(DELETE, "/api/articles/" + article, admin(), null).expectStatus().isNoContent();
    }

    @Test
    void searchesWithoutResultAreCountedWithoutThePersonOrTheirNumbers() {
        var word = "é" + UUID.randomUUID().toString().replaceAll("[-0-9]", "x");
        missed(word + " 0612345678  zoe@example.org Badge", requester);
        missed(word.toUpperCase() + " badge", agent);
        missed("0612345678", requester);

        var all = json(get("/api/missed-searches", admin()));
        var found = all.valueStream().filter(search -> search.get("words").asString().startsWith(word)).toList();
        assertThat(found).hasSize(1);
        assertThat(found.getFirst().get("words").asString()).isEqualTo(word + " Badge");
        assertThat(found.getFirst().get("times").asInt()).isEqualTo(2);
        assertThat(found.getFirst().propertyNames()).containsExactlyInAnyOrder("id", "words", "times", "lastAt");
        assertThat(all.toString()).doesNotContain("0612345678");

        var path = "/api/missed-searches/" + found.getFirst().get("id").asString();
        call(DELETE, path, admin(), null).expectStatus().isNoContent();
        expectProblem(call(DELETE, path, admin(), null), NOT_FOUND);
    }

    private void missed(String words, String token) {
        post("/api/missed-searches", token, "{\"words\": \"" + words + "\"}").expectStatus().isNoContent();
    }

    private void resolve() {
        for (var status : List.of("IN_PROGRESS", "RESOLVED")) {
            put(path("status"), agent, "{\"status\": \"" + status + "\"}").expectStatus().isOk();
        }
    }

    private void reply(String text, boolean internal) {
        post(path("messages"), agent, "{\"body\": \"" + text + "\", \"internal\": " + internal + "}").expectStatus().isOk();
    }

    private ResponseSpec propose(String body) {
        return post(path("article-proposal"), agent, body);
    }

    /** That of this ticket, or null. */
    private JsonNode proposal() {
        return json(get("/api/article-proposals", admin())).valueStream()
                .filter(proposal -> proposal.get("ticketNumber").asLong() == number).findFirst().orElse(null);
    }

    private String path(String end) {
        return "/api/tickets/" + number + "/" + end;
    }

    private static JsonNode json(ResponseSpec response) {
        return response.expectStatus().is2xxSuccessful().expectBody(JsonNode.class).returnResult().getResponseBody();
    }
}
