package io.github.khalidmhasni.ticketing;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.stream.Stream;

import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.client.RestTestClient;
import tools.jackson.databind.JsonNode;

import io.github.khalidmhasni.ticketing.email.EmailJob;

import static org.assertj.core.api.Assertions.assertThat;

@TestPropertySource(properties = {"spring.mail.host=127.0.0.1", "spring.mail.port=${test.mail.port}",
        "app.email.from=tickets@example.org", "app.email.app-url=https://tickets.example.org/", "app.email.cron=-"})
class EmailTest extends ApiTest {

    /** Free while no test has a mail server there: that is the outage. */
    private static final int PORT;

    static {
        try (var probe = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) {
            PORT = probe.getLocalPort();
            System.setProperty("test.mail.port", String.valueOf(PORT));
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    private static final String SECRET = "Mot de passe oublié de Mme X";

    @Autowired
    private EmailJob job;

    @Autowired
    private JdbcClient jdbc;

    private final UUID requesterId = UUID.randomUUID();
    private final String requester = KEYCLOAK.token(requesterId, "Demandeur A",
            claims -> claims.claim("email", requesterId + "@example.org"), "requester");
    private final String agent = agent();
    private MailServer server;

    @BeforeEach
    void forgetOlderEmails() {
        jdbc.sql("DELETE FROM email").update();
    }

    @AfterEach
    void stopServer() throws IOException {
        if (server != null) {
            server.close();
        }
    }

    @ParameterizedTest
    @CsvSource(textBlock = """
            fr, Vous pouvez maintenant ouvrir des tickets, nous attendons votre réponse, résolu
            ar, يمكنكم الآن فتح التذاكر,                    ننتظر جوابكم,                  تم الحل
            en, You can now open tickets,                  we need your answer,           resolved
            """)
    void requesterIsToldInTheirLanguageWithNothingButTheNumberAndTheLink(String language, String attached,
            String question, String resolved) throws Exception {
        server = new MailServer(null);
        openApp(language);

        attach(requesterId);
        var ticket = create();
        post(path(ticket) + "/messages", agent, "{\"body\": \"%s ?\", \"internal\": false}".formatted(SECRET)).expectStatus().isOk();
        move(ticket, "IN_PROGRESS");
        move(ticket, "WAITING");
        job.run();
        move(ticket, "IN_PROGRESS");
        move(ticket, "RESOLVED");
        job.run();
        job.run();

        assertThat(server.received).hasSize(3);
        for (var message : server.received) {
            assertThat(message.getAllRecipients()).extracting(Object::toString).containsExactly(requesterId + "@example.org");
            assertThat(message.getFrom()).extracting(Object::toString).containsExactly("tickets@example.org");
            assertThat(message.getSubject() + message.getContent()).doesNotContain(SECRET, "Demandeur A");
        }
        assertThat(server.received.get(0).getSubject()).isEqualTo(attached);
        assertThat(server.received.get(0).getContent().toString()).contains("https://tickets.example.org/" + language + "/tickets/new");
        assertThat(server.received.get(1).getSubject()).contains(question, String.valueOf(ticket));
        assertThat(server.received.get(2).getSubject()).contains(resolved, String.valueOf(ticket));
        assertThat(server.received.get(2).getContent().toString())
                .contains("https://tickets.example.org/" + language + "/tickets/" + ticket);
    }

    @Test
    void duringAnOutageRequestsWorkAndTheEmailIsSentOnceAfterIt() throws Exception {
        openApp("fr");
        attach(requesterId);
        job.run();
        job.run();
        assertThat(waiting()).isEqualTo(1);

        server = new MailServer(null);
        // As two replicas would
        CompletableFuture.allOf(Stream.generate(() -> CompletableFuture.runAsync(job::run)).limit(4)
                .toArray(CompletableFuture[]::new)).join();
        job.run();

        assertThat(server.received).hasSize(1);
        assertThat(waiting()).isZero();
    }

    /** 450 is what a server answers that wants strangers to come back later, 451 when it has a problem of its own. */
    @ParameterizedTest
    @ValueSource(strings = {"RCPT 450", "DATA 451", ". 452"})
    void refusedForNowIsTriedAgainLater(String refusal) throws Exception {
        server = new MailServer(refusal);
        openApp("fr");
        attach(requesterId);
        job.run();
        job.run();
        assertThat(server.received).isEmpty();
        assertThat(waiting()).isEqualTo(1);
        server.close();

        server = new MailServer(null);
        job.run();
        assertThat(server.received).isEmpty();
        jdbc.sql("UPDATE email SET not_before = now()").update();
        job.run();
        assertThat(server.received).hasSize(1);
    }

    /** Refused for good, or gone silent once it had the whole email: it may have been delivered. */
    @ParameterizedTest
    @ValueSource(strings = {"RCPT 550", ". hang up"})
    void neverSentAgainWhenRefusedOrPerhapsDelivered(String refusal) throws Exception {
        server = new MailServer(refusal);
        openApp("fr");
        attach(requesterId);
        job.run();
        assertThat(waiting()).isZero();
    }

    @Test
    void nothingThatIsNoLongerTrueIsSent() throws Exception {
        openApp("fr");
        attach(requesterId);
        var ticket = create();
        move(ticket, "IN_PROGRESS");
        move(ticket, "WAITING");
        post(path(ticket) + "/messages", requester, "{\"body\": \"Au 2e étage\", \"internal\": false}").expectStatus().isOk();
        put("/api/users/%s/active".formatted(requesterId), admin(), "{\"active\": false}").expectStatus().isOk();

        server = new MailServer(null);
        job.run();

        assertThat(server.received).isEmpty();
        assertThat(waiting()).isZero();
    }

    @Test
    void onlyTheRequesterIsToldAndOnlyWhenSomebodyElseDidIt() {
        openApp("fr");
        attach(requesterId);
        jdbc.sql("DELETE FROM email").update();
        // Attached before: they can open tickets already
        attach(requesterId);
        put("/api/users/%s/entity".formatted(requesterId), admin(), "{\"entityId\": null}").expectStatus().isOk();
        assertThat(waiting()).isZero();

        attach(requesterId);
        jdbc.sql("DELETE FROM email").update();
        var ticket = create();
        move(ticket, "IN_PROGRESS");
        post(path(ticket) + "/messages", agent, "{\"body\": \"Note\", \"internal\": true}").expectStatus().isOk();
        assertThat(waiting()).isZero();
        jdbc.sql("UPDATE ticket SET requester_id = ? WHERE number = ?").params(idOf(agent), ticket).update();
        move(ticket, "RESOLVED");
        assertThat(waiting()).isZero();
    }

    private void openApp(String language) {
        RestTestClient.bindToServer().baseUrl("http://localhost:" + port).build().method(HttpMethod.GET).uri("/api/me")
                .header(HttpHeaders.ACCEPT_LANGUAGE, language).headers(headers -> headers.setBearerAuth(requester))
                .exchange().expectStatus().isOk();
    }

    private void attach(UUID userId) {
        var entity = jdbc.sql("SELECT id FROM entity LIMIT 1").query(UUID.class).single();
        put("/api/users/%s/entity".formatted(userId), admin(), "{\"entityId\": \"%s\"}".formatted(entity)).expectStatus().isOk();
    }

    private long create() {
        return post("/api/tickets", requester, """
                {"category": "ACCOUNT", "priority": "NORMAL", "subject": "%s", "description": "%s"}""".formatted(SECRET, SECRET))
                .expectStatus().isCreated().expectBody(JsonNode.class).returnResult().getResponseBody().get("number").asLong();
    }

    private void move(long ticket, String status) {
        put(path(ticket) + "/status", agent, "{\"status\": \"%s\"}".formatted(status)).expectStatus().isOk();
    }

    private UUID idOf(String token) {
        return UUID.fromString(get("/api/me", token).expectBody(JsonNode.class).returnResult().getResponseBody()
                .get("id").asString());
    }

    private static String path(long ticket) {
        return "/api/tickets/" + ticket;
    }

    private long waiting() {
        return jdbc.sql("SELECT count(*) FROM email").query(Long.class).single();
    }

    /** Just enough SMTP. It refuses at one command with a code or, for "hang up", without an answer. */
    private static class MailServer implements AutoCloseable {

        final List<MimeMessage> received = new CopyOnWriteArrayList<>();
        private final ServerSocket socket = new ServerSocket(PORT, 50, InetAddress.getLoopbackAddress());
        private final String refusal;

        MailServer(String refusal) throws IOException {
            this.refusal = refusal;
            Thread.ofVirtual().start(() -> {
                while (!socket.isClosed()) {
                    try {
                        var client = socket.accept();
                        Thread.ofVirtual().start(() -> talk(client));
                    } catch (IOException closed) {
                        return;
                    }
                }
            });
        }

        private void talk(Socket client) {
            try (client; var in = new BufferedReader(new InputStreamReader(client.getInputStream(), StandardCharsets.UTF_8))) {
                answer(client, "220 test");
                for (String line; (line = in.readLine()) != null;) {
                    var command = line.split("[ :]")[0].toUpperCase();
                    if (refuses(client, command)) {
                        continue;
                    }
                    if (command.equals("DATA")) {
                        answer(client, "354 go on");
                        var lines = new ArrayList<String>();
                        while (!(line = in.readLine()).equals(".")) {
                            lines.add(line.startsWith(".") ? line.substring(1) : line);
                        }
                        if (refuses(client, ".")) {
                            continue;
                        }
                        received.add(new MimeMessage(Session.getInstance(new Properties()), new ByteArrayInputStream(
                                String.join("\r\n", lines).getBytes(StandardCharsets.UTF_8))));
                    }
                    answer(client, "250 fine");
                }
            } catch (Exception closed) {
                // The test goes on without this connection
            }
        }

        private boolean refuses(Socket client, String command) throws IOException {
            if (refusal == null || !refusal.startsWith(command + " ")) {
                return false;
            }
            if (refusal.endsWith("hang up")) {
                client.close();
            } else {
                answer(client, refusal.substring(command.length() + 1) + " no");
            }
            return true;
        }

        private static void answer(Socket client, String text) throws IOException {
            client.getOutputStream().write((text + "\r\n").getBytes(StandardCharsets.US_ASCII));
        }

        @Override
        public void close() throws IOException {
            socket.close();
        }
    }
}
