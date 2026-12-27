package io.github.khalidmhasni.ticketing;

import java.io.IOException;
import java.net.InetAddress;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Random;
import java.util.UUID;
import java.util.function.IntSupplier;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.TestPropertySource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

/** With the limits of application.yaml, also for the one that the other tests raise. Counts start again every minute, so a test may need twice the limit. */
@TestPropertySource(properties = "app.rate-limit.concurrent-bodies-per-user=5")
class RateLimitTest extends ApiTest {

    private final Random random = new Random();

    @ParameterizedTest
    @CsvSource({"GET, /api/tickets?q=printer", "HEAD, /api/tickets?q=printer", "GET, /api/tickets/export",
            "GET, /api/tickets/%65xport", "POST, /api/tickets/0/attachments"})
    void costlyCallsAreLimitedPerUser(String method, String path) {
        var user = agent();
        IntSupplier callCostly = () -> callRaw(HttpMethod.valueOf(method), path, user)
                .returnResult(String.class).getStatus().value();

        assertThat(callsUntilRefused(callCostly, 2 * 60)).isGreaterThan(60);
        var refused = callRaw(HttpMethod.valueOf(method), path, user);
        refused.expectStatus().isEqualTo(HttpStatus.TOO_MANY_REQUESTS)
                .expectHeader().value(HttpHeaders.RETRY_AFTER, wait -> assertThat(Integer.parseInt(wait)).isBetween(1, 60));
        get("/api/me", user).expectStatus().isOk();
        get("/api/tickets?q=printer", agent()).expectStatus().isOk();
    }

    /** The web app calls for everybody from one address. */
    @Test
    void badTokensAreLimitedPerAddressWithoutBlockingGoodOnes() throws Exception {
        // Another address of this computer, so that other tests keep their count.
        try (var stranger = HttpClient.newBuilder().localAddress(InetAddress.getByName("127.0.0.9")).build()) {
            assertThat(callsUntilRefused(() -> send(stranger, "/api/me", "not-a-token"), 2 * 300)).isGreaterThan(300);

            assertThat(send(stranger, "/api/me", requester())).isEqualTo(200);
            assertThat(send(stranger, "/livez", null)).isEqualTo(200);
        }
    }

    /** Each of these requests holds a thread while it waits for the rest of its body. */
    @Test
    void slowRequestsOfOneUserDoNotBlockTheOthers() throws Exception {
        var slowUser = KEYCLOAK.token(UUID.randomUUID(), "Slow", "requester");
        var sockets = new ArrayList<Socket>();
        try {
            for (int i = 0; i < 5; i++) {
                var socket = new Socket("127.0.0.1", port);
                sockets.add(socket);
                socket.getOutputStream().write("""
                        POST /api/tickets HTTP/1.1\r
                        Host: localhost\r
                        Authorization: Bearer %s\r
                        Content-Type: application/json\r
                        Content-Length: 100\r
                        \r
                        {""".formatted(slowUser).getBytes(StandardCharsets.US_ASCII));
            }

            await().atMost(Duration.ofSeconds(5)).untilAsserted(() ->
                    post("/api/tickets", slowUser, "{}").expectStatus().isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
            get("/api/me", slowUser).expectStatus().isOk();
            get("/api/me", requester()).expectStatus().isOk();
        } finally {
            for (var socket : sockets) {
                socket.close();
            }
        }
        await().atMost(Duration.ofSeconds(5)).untilAsserted(() ->
                post("/api/tickets", slowUser, "{}").expectStatus().isEqualTo(HttpStatus.BAD_REQUEST));
    }

    private static int callsUntilRefused(IntSupplier call, int max) {
        for (int i = 1; i <= max + 1; i++) {
            if (call.getAsInt() == 429) {
                return i;
            }
        }
        throw new AssertionError("Never refused");
    }

    private int send(HttpClient client, String path, String token) {
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path));
        // A new lie each time, which must not make a new caller.
        request.header("X-Forwarded-For", "10.0.%d.%d".formatted(random.nextInt(256), random.nextInt(256)));
        if (token != null) {
            request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
        }
        try {
            return client.send(request.build(), HttpResponse.BodyHandlers.discarding()).statusCode();
        } catch (IOException | InterruptedException exception) {
            throw new IllegalStateException(exception);
        }
    }
}
