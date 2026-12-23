package io.github.khalidmhasni.ticketing;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

/** Publishes a public key like Keycloak does, and signs tokens with the private key. */
public final class KeycloakStub {

    /** While false every request gets a 503, as when Keycloak is still starting. */
    public volatile boolean ready;

    /** While true requests get no answer at all. */
    public volatile boolean silent;

    public final String issuer;
    private volatile RSAKey key = newKey("test-key");

    public KeycloakStub() {
        try {
            var server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
            issuer = "http://localhost:%d/realms/ticketing".formatted(server.getAddress().getPort());
            server.createContext("/realms/ticketing/protocol/openid-connect/certs", this::sendKeys);
            server.start();
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    /** A valid access token. */
    public String token(UUID subject, String name, String... roles) {
        return token(subject, name, claims -> { }, roles);
    }

    /** An access token with some claims changed. */
    String token(UUID subject, String name, Consumer<JWTClaimsSet.Builder> changes, String... roles) {
        return sign(key, subject, name, changes, roles);
    }

    /** A token that is right in every way, except that Keycloak did not sign it. */
    String forgedToken(UUID subject, String name, String... roles) {
        return sign(newKey(key.getKeyID()), subject, name, claims -> { }, roles);
    }

    /** A token signed with a key that is not published: Keycloak may have changed it, or it is a lie. */
    public String tokenWithUnknownKey(UUID subject, String name, String... roles) {
        return sign(newKey("unknown-key"), subject, name, claims -> { }, roles);
    }

    public void rotateKey() {
        key = newKey(UUID.randomUUID().toString());
    }

    /** What an attacker knows as well. */
    RSAKey publicKey() {
        return key.toPublicJWK();
    }

    private String sign(RSAKey signingKey, UUID subject, String name, Consumer<JWTClaimsSet.Builder> changes,
            String... roles) {
        var claims = new JWTClaimsSet.Builder()
                .issuer(issuer)
                .audience(List.of("ticketing-api", "account"))
                .expirationTime(Date.from(Instant.now().plusSeconds(300)))
                .subject(subject.toString())
                .claim("name", name)
                .claim("email", "%s@example.org".formatted(subject))
                .claim("realm_access", Map.of("roles", List.of(roles)));
        changes.accept(claims);
        var header = new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(signingKey.getKeyID()).build();
        var token = new SignedJWT(header, claims.build());
        try {
            token.sign(new RSASSASigner(signingKey));
        } catch (JOSEException exception) {
            throw new IllegalStateException(exception);
        }
        return token.serialize();
    }

    private void sendKeys(HttpExchange exchange) throws IOException {
        try (exchange) {
            while (silent) {
                Thread.sleep(50);
            }
            var body = new JWKSet(key.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(ready ? 200 : 503, body.length);
            exchange.getResponseBody().write(body);
        } catch (InterruptedException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static RSAKey newKey(String id) {
        try {
            return new RSAKeyGenerator(2048).keyID(id).generate();
        } catch (JOSEException exception) {
            throw new IllegalStateException(exception);
        }
    }
}
