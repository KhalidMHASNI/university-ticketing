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
import com.sun.net.httpserver.HttpServer;

/** Publishes a discovery document and a public key like Keycloak does, and signs tokens with the private key. */
final class KeycloakStub {

    /** While false every request gets a 503, as when Keycloak is still starting. */
    volatile boolean ready;

    final String issuer;
    private final RSAKey key = newKey();

    KeycloakStub() {
        try {
            var server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
            issuer = "http://localhost:%d/realms/ticketing".formatted(server.getAddress().getPort());
            serve(server, "/realms/ticketing/.well-known/openid-configuration", """
                    {"issuer": "%s", "jwks_uri": "%s/certs"}""".formatted(issuer, issuer));
            serve(server, "/realms/ticketing/certs", new JWKSet(key.toPublicJWK()).toString());
            server.start();
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    /** A valid access token. */
    String token(UUID subject, String name, String... roles) {
        return token(subject, name, claims -> { }, roles);
    }

    /** An access token with some claims changed. */
    String token(UUID subject, String name, Consumer<JWTClaimsSet.Builder> changes, String... roles) {
        return sign(key, subject, name, changes, roles);
    }

    /** A token that is right in every way, except that Keycloak did not sign it. */
    String forgedToken(UUID subject, String name, String... roles) {
        return sign(newKey(), subject, name, claims -> { }, roles);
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
        var header = new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(key.getKeyID()).build();
        var token = new SignedJWT(header, claims.build());
        try {
            token.sign(new RSASSASigner(signingKey));
        } catch (JOSEException exception) {
            throw new IllegalStateException(exception);
        }
        return token.serialize();
    }

    private void serve(HttpServer server, String path, String json) {
        server.createContext(path, exchange -> {
            try (exchange) {
                var body = json.getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(ready ? 200 : 503, body.length);
                exchange.getResponseBody().write(body);
            }
        });
    }

    private static RSAKey newKey() {
        try {
            return new RSAKeyGenerator(2048).keyID("test-key").generate();
        } catch (JOSEException exception) {
            throw new IllegalStateException(exception);
        }
    }
}
