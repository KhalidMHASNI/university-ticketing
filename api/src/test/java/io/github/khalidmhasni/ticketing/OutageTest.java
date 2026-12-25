package io.github.khalidmhasni.ticketing;

import java.sql.Connection;
import java.sql.SQLException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.UUID;

import javax.sql.DataSource;

import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE;

/** SigningKeysTest looks closer at Keycloak being away. */
class OutageTest extends ApiTest {

    @Autowired
    private DataSource database;

    @Test
    void withoutKeycloakKnownKeysStillWorkAndUnknownOnesAreAnOutage() {
        var token = requester();
        get("/api/me", token).expectStatus().isOk();
        KEYCLOAK.ready = false;

        get("/api/me", token).expectStatus().isOk();
        var response = get("/api/me", KEYCLOAK.tokenWithUnknownKey(UUID.randomUUID(), "Demandeur A", "requester"));
        response.expectHeader().valueEquals(HttpHeaders.RETRY_AFTER, "5").expectHeader().exists("X-Request-Id");
        expectProblem(response, SERVICE_UNAVAILABLE);
    }

    @Test
    void exhaustedPoolIsAnOutageAndSaidSoon() throws SQLException {
        var token = requester();
        var taken = new ArrayList<Connection>();
        try {
            for (int i = 0; i < ((HikariDataSource) database).getMaximumPoolSize(); i++) {
                taken.add(database.getConnection());
            }
            var start = System.nanoTime();
            var response = get("/api/entities", token);

            assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(5));
            response.expectHeader().valueEquals(HttpHeaders.RETRY_AFTER, "5");
            expectProblem(response, SERVICE_UNAVAILABLE);
        } finally {
            for (var connection : taken) {
                connection.close();
            }
        }
        get("/api/entities", token).expectStatus().isOk();
    }
}
