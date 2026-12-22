package io.github.khalidmhasni.ticketing;

import java.time.Instant;
import java.util.Date;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.stream.Stream;

import com.nimbusds.jwt.JWTClaimsSet;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.http.HttpHeaders;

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
        get("/api/me", KEYCLOAK.token(USER, "Amina", "requester")).expectStatus().isOk();
    }

    @Test
    void forgedSignatureIsRejected() {
        expectProblem(get("/api/me", KEYCLOAK.forgedToken(USER, "Amina", "admin")), UNAUTHORIZED);
    }

    @Test
    void malformedTokenIsRejected() {
        expectProblem(get("/api/me", "not-a-token"), UNAUTHORIZED);
    }

    @ParameterizedTest
    @MethodSource
    void wrongClaimIsRejected(Consumer<JWTClaimsSet.Builder> change) {
        expectProblem(get("/api/me", KEYCLOAK.token(USER, "Amina", change, "admin")), UNAUTHORIZED);
    }

    static Stream<Named<Consumer<JWTClaimsSet.Builder>>> wrongClaimIsRejected() {
        return Stream.of(
                Named.of("other issuer", claims -> claims.issuer("http://localhost/realms/other")),
                Named.of("other audience", claims -> claims.audience("web")),
                Named.of("no audience", claims -> claims.audience((String) null)),
                // Beyond the 60 seconds of clock difference that Spring Security tolerates.
                Named.of("expired", claims -> claims.expirationTime(Date.from(Instant.now().minusSeconds(120)))),
                Named.of("no subject", claims -> claims.subject(null)),
                Named.of("subject is not a UUID", claims -> claims.subject("amina")));
    }
}
