package io.github.khalidmhasni.ticketing;

import java.net.URI;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.stream.Stream;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.JWSSigner;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.PlainJWT;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.http.HttpHeaders;

import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.HttpStatus.UNAUTHORIZED;

/** Every token goes through the decoder that runs in production. */
class TokenTest extends ApiTest {

    private static final UUID USER = UUID.randomUUID();

    @Test
    void tokenIsRequired() {
        var response = get("/api/me", null);

        response.expectHeader().valueMatches(HttpHeaders.WWW_AUTHENTICATE, "Bearer.*");
        expectProblem(response, UNAUTHORIZED);
    }

    @Test
    void validTokenIsAccepted() {
        get("/api/me", KEYCLOAK.token(USER, "Demandeur A", "requester")).expectStatus().isOk();
    }

    @Test
    void forgedSignatureIsRejected() {
        expectProblem(get("/api/me", KEYCLOAK.forgedToken(USER, "Demandeur A", "admin")), UNAUTHORIZED);
    }

    @Test
    void malformedTokenIsRejected() {
        expectProblem(get("/api/me", "not-a-token"), UNAUTHORIZED);
    }

    /** The header is the attacker's: it must choose neither the algorithm nor the key. */
    @ParameterizedTest
    @MethodSource
    void trickyHeaderIsRejected(JWSHeader header, JWSSigner signer) throws JOSEException {
        var token = new SignedJWT(header, adminClaims());
        token.sign(signer);

        expectProblem(get("/api/users", token.serialize()), UNAUTHORIZED);
    }

    static Stream<Arguments> trickyHeaderIsRejected() throws JOSEException {
        var published = KEYCLOAK.publicKey();
        var own = new RSAKeyGenerator(2048).keyID(published.getKeyID()).generate();
        var signer = new RSASSASigner(own);
        var elsewhere = URI.create(KEYCLOAK.issuer + "/evil");
        return Stream.of(
                Arguments.of(new JWSHeader.Builder(JWSAlgorithm.HS256).keyID(published.getKeyID()).build(),
                        new MACSigner(published.toRSAPublicKey().getEncoded())),
                Arguments.of(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(own.getKeyID())
                        .jwk(own.toPublicJWK()).build(), signer),
                Arguments.of(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(own.getKeyID())
                        .jwkURL(elsewhere).x509CertURL(elsewhere).build(), signer),
                Arguments.of(new JWSHeader.Builder(JWSAlgorithm.RS256).build(), signer));
    }

    @Test
    void unsignedTokenIsRejected() {
        expectProblem(get("/api/users", new PlainJWT(adminClaims()).serialize()), UNAUTHORIZED);
    }

    private static JWTClaimsSet adminClaims() {
        return new JWTClaimsSet.Builder().issuer(KEYCLOAK.issuer).audience("ticketing-api").subject(USER.toString())
                .expirationTime(Date.from(Instant.now().plusSeconds(300)))
                .claim("realm_access", Map.of("roles", List.of("admin")))
                .build();
    }

    /** What an assistant reads leaves the university, so somebody has to switch it on first. */
    @Test
    void assistantsAreOffByDefault() {
        for (var audience : List.of(List.of("ticketing-mcp"), List.of("ticketing-api", "ticketing-mcp"))) {
            var token = KEYCLOAK.token(USER, "Demandeur A", claims -> claims.audience(audience)
                    .claim("scope", "tickets.read tickets.write"), "requester");
            expectProblem(get("/api/me", token), UNAUTHORIZED);
        }
        expectProblem(post("/mcp", null, "{}"), UNAUTHORIZED);
        expectProblem(post("/mcp", requester(), "{}"), NOT_FOUND);
        expectProblem(get("/.well-known/oauth-protected-resource/mcp", null), NOT_FOUND);
        expectProblem(get("/.well-known/oauth-protected-resource", null), NOT_FOUND);
    }

    @ParameterizedTest
    @MethodSource
    void wrongClaimIsRejected(Consumer<JWTClaimsSet.Builder> change) {
        expectProblem(get("/api/me", KEYCLOAK.token(USER, "Demandeur A", change, "admin")), UNAUTHORIZED);
    }

    static Stream<Named<Consumer<JWTClaimsSet.Builder>>> wrongClaimIsRejected() {
        return Stream.of(
                Named.of("other issuer", claims -> claims.issuer("http://localhost/realms/other")),
                Named.of("other audience", claims -> claims.audience("web")),
                Named.of("no audience", claims -> claims.audience((String) null)),
                // Beyond the 60 seconds of clock difference that Spring Security tolerates.
                Named.of("expired", claims -> claims.expirationTime(Date.from(Instant.now().minusSeconds(120)))),
                Named.of("no expiry", claims -> claims.issueTime(new Date()).expirationTime(null)),
                Named.of("no subject", claims -> claims.subject(null)),
                Named.of("subject is not a UUID", claims -> claims.subject("demandeur")));
    }
}
