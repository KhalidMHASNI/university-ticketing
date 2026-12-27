package io.github.khalidmhasni.ticketing.attachment;

import java.io.DataInputStream;
import java.io.IOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.util.Random;
import java.util.concurrent.CompletableFuture;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Against a stand-in that reads the protocol of ClamAV as its manual describes it. */
class VirusScannerTest {

    private final byte[] content = new byte[20_000];

    VirusScannerTest() {
        new Random(1).nextBytes(content);
    }

    @Test
    void wholeFileIsSentAndCleanOnePasses() throws Exception {
        assertThat(scan("stream: OK\0")).isEqualTo(content);
    }

    @Test
    void virusIsRefused() {
        assertThatThrownBy(() -> scan("stream: Eicar-Test-Signature FOUND\0")).satisfies(e -> hasStatus(e, 422));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "INSTREAM size limit exceeded. ERROR\0", "stream: OK, or not\0"})
    void anyOtherAnswerIsRefused(String answer) {
        assertThatThrownBy(() -> scan(answer)).satisfies(e -> hasStatus(e, 503));
    }

    @Test
    void nothingPassesWithoutTheScannerUnlessItIsOff() throws Exception {
        int closed;
        try (var socket = new ServerSocket(0)) {
            closed = socket.getLocalPort();
        }
        var file = new MockMultipartFile("file", content);
        assertThatThrownBy(() -> new VirusScanner("127.0.0.1", closed).check(file)).satisfies(e -> hasStatus(e, 503));
        new VirusScanner("", closed).check(file);
    }

    private static void hasStatus(Throwable exception, int status) {
        assertThat(((ResponseStatusException) exception).getStatusCode()).isEqualTo(HttpStatus.valueOf(status));
    }

    private byte[] scan(String answer) throws Exception {
        try (var server = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))) {
            var received = CompletableFuture.supplyAsync(() -> receive(server, answer));
            new VirusScanner("127.0.0.1", server.getLocalPort()).check(new MockMultipartFile("file", content));
            return received.get();
        }
    }

    private static byte[] receive(ServerSocket server, String answer) {
        try (var socket = server.accept(); var all = new java.io.ByteArrayOutputStream()) {
            var in = new DataInputStream(socket.getInputStream());
            assertThat(new String(in.readNBytes(10), StandardCharsets.US_ASCII)).isEqualTo("zINSTREAM\0");
            for (var length = in.readInt(); length > 0; length = in.readInt()) {
                all.write(in.readNBytes(length));
            }
            socket.getOutputStream().write(answer.getBytes(StandardCharsets.US_ASCII));
            return all.toByteArray();
        } catch (IOException exception) {
            throw new java.io.UncheckedIOException(exception);
        }
    }
}
