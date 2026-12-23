package io.github.khalidmhasni.ticketing.security;

import java.net.MalformedURLException;
import java.net.URI;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

import io.github.khalidmhasni.ticketing.KeycloakStub;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.junit.jupiter.api.Assertions.assertTimeout;

/** An exception other than BadJwtException means "cannot tell", which becomes a 503 instead of a 401. */
class SigningKeysTest {

    private final KeycloakStub keycloak = new KeycloakStub();
    private JwtDecoder decoder;

    @BeforeEach
    void createDecoder() throws MalformedURLException {
        keycloak.ready = true;
        var config = new SigningKeysConfig();
        var builder = NimbusJwtDecoder.withJwkSetUri("http://localhost/not-used");
        config.useSigningKeys(config.signingKeys(
                URI.create(keycloak.issuer + "/protocol/openid-connect/certs").toURL())).customize(builder);
        decoder = builder.build();
    }

    @Test
    void changedKeyIsPickedUpAtOnce() {
        decoder.decode(token());
        keycloak.rotateKey();

        assertThat(decoder.decode(token())).isNotNull();
    }

    @Test
    void knownKeyNeverWaitsForKeycloak() throws Exception {
        var token = token();
        decoder.decode(token);
        keycloak.silent = true;

        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var unknown = executor.submit(() -> catchThrowable(() ->
                    decoder.decode(keycloak.tokenWithUnknownKey(UUID.randomUUID(), "Amina"))));
            Thread.sleep(300);
            assertTimeout(Duration.ofMillis(500), () -> decoder.decode(token));
            assertThat(unknown.isDone()).isFalse();
            assertThat(unknown.get()).isInstanceOf(JwtException.class).isNotInstanceOf(BadJwtException.class);
        } finally {
            keycloak.silent = false;
        }
    }

    @Test
    void silentKeycloakIsReportedSoonToEveryone() {
        var token = token();
        keycloak.silent = true;

        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var answers = IntStream.range(0, 50)
                    .mapToObj(i -> executor.submit(() -> catchThrowable(() -> decoder.decode(token)))).toList();
            // One waits for the answer, the others for the first; not one after the other.
            assertTimeout(Duration.ofSeconds(7), () -> {
                for (var answer : answers) {
                    assertThat(answer.get()).isInstanceOf(JwtException.class).isNotInstanceOf(BadJwtException.class);
                }
            });
        } finally {
            keycloak.silent = false;
        }
    }

    private String token() {
        return keycloak.token(UUID.randomUUID(), "Amina");
    }
}
