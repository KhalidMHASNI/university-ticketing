package io.github.khalidmhasni.ticketing.security;

import java.net.MalformedURLException;
import java.net.URI;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;

import com.nimbusds.jose.KeySourceException;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.source.JWKSetBasedJWKSource;
import com.nimbusds.jose.jwk.source.JWKSetCacheRefreshEvaluator;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.proc.SecurityContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

import io.github.khalidmhasni.ticketing.KeycloakStub;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.awaitility.Awaitility.await;
import static org.junit.jupiter.api.Assertions.assertTimeout;

/** An exception other than BadJwtException means "cannot tell", which becomes a 503 instead of a 401. */
class SigningKeysTest {

    private final long start = System.currentTimeMillis();
    private final KeycloakStub keycloak = new KeycloakStub();
    private JWKSource<SecurityContext> keys;
    private JwtDecoder decoder;

    @BeforeEach
    void createDecoder() throws MalformedURLException {
        keycloak.ready = true;
        var config = new SigningKeysConfig();
        var builder = NimbusJwtDecoder.withJwkSetUri("http://localhost/not-used");
        keys = config.signingKeys(URI.create(keycloak.issuer + "/protocol/openid-connect/certs").toURL());
        config.useSigningKeys(keys).customize(builder);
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
                    decoder.decode(keycloak.tokenWithUnknownKey(UUID.randomUUID(), "Demandeur A"))));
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

    @Test
    void onlyAFewRequestsWaitForSilentKeycloak() {
        decoder.decode(token());
        var unknown = keycloak.tokenWithUnknownKey(UUID.randomUUID(), "Demandeur A");
        keycloak.silent = true;

        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var answers = IntStream.range(0, 100)
                    .mapToObj(i -> executor.submit(() -> catchThrowable(() -> decoder.decode(unknown)))).toList();
            await().atMost(Duration.ofMillis(900)).until(() -> answers.stream().filter(Future::isDone).count() >= 80);
        } finally {
            keycloak.silent = false;
        }
    }

    /** Withdrawn keys go within minutes, but an outage does not take the current ones away at once. */
    @Test
    void keysAreRefreshedInTheBackgroundAndKeptForAnHour() throws Exception {
        var first = keysAfter(0).toString();
        keycloak.rotateKey();
        assertThat(keysAfter(4).toString()).isEqualTo(first);
        await().until(() -> !keysAfter(6).toString().equals(first));

        keycloak.ready = false;
        assertThat(keysAfter(6 + 59).toString()).isNotEqualTo(first);
        assertThatThrownBy(() -> keysAfter(6 + 61)).isInstanceOf(KeySourceException.class);
    }

    private JWKSet keysAfter(int minutes) throws KeySourceException {
        return ((JWKSetBasedJWKSource<SecurityContext>) keys).getJWKSetSource().getJWKSet(
                JWKSetCacheRefreshEvaluator.noRefresh(), start + Duration.ofMinutes(minutes).toMillis(), null);
    }

    private String token() {
        return keycloak.token(UUID.randomUUID(), "Demandeur A");
    }
}
