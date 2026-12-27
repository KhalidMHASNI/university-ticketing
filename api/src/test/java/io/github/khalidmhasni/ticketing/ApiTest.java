package io.github.khalidmhasni.ticketing;

import java.net.URI;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.client.RestTestClient;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * The real application over HTTP with a real database; only Keycloak is a stub.
 * All tests share one Spring context, one container and its data, so each test creates the users it needs.
 */
// Spring Boot turns the export of metrics off in tests.
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT,
        properties = {"management.prometheus.metrics.export.enabled=true",
                // Many tests let one person do the same thing many times at the same moment. See RateLimitTest.
                "app.rate-limit.concurrent-bodies-per-user=20"})
abstract class ApiTest {

    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18-alpine");

    /** The owner of the tables, for what the application itself may not do. */
    static final JdbcClient OWNER;

    /** Not ready until the first test runs, which proves that the application starts without Keycloak. */
    static final KeycloakStub KEYCLOAK = new KeycloakStub();

    static {
        POSTGRES.start();
        OWNER = JdbcClient.create(new DriverManagerDataSource(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword()));
        // As in deploy/databases.sql: the application reads and writes rows, and nothing else.
        OWNER.sql("""
                CREATE USER app PASSWORD 'app';
                ALTER DEFAULT PRIVILEGES GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app
                """).update();
    }

    @LocalServerPort
    int port;

    private RestTestClient http;

    @DynamicPropertySource
    static void configure(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        properties.add("spring.datasource.username", () -> "app");
        properties.add("spring.datasource.password", () -> "app");
        properties.add("spring.flyway.user", POSTGRES::getUsername);
        properties.add("spring.flyway.password", POSTGRES::getPassword);
        properties.add("OIDC_ISSUER_URI", () -> KEYCLOAK.issuer);
        // Off: a test that needs the job calls it.
        properties.add("notification.cron", () -> "-");
    }

    @BeforeEach
    void connect() {
        KEYCLOAK.ready = true;
        http = RestTestClient.bindToServer().baseUrl("http://localhost:" + port).build();
    }

    /** Sends a request; token and body may be null. */
    RestTestClient.ResponseSpec call(HttpMethod method, String path, String token, String body) {
        var request = http.method(method).uri(path);
        if (token != null) {
            request.headers(headers -> headers.setBearerAuth(token));
        }
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).body(body);
        }
        return request.exchange();
    }

    /** Sends the path exactly as given, where the other methods would encode it. */
    RestTestClient.ResponseSpec callRaw(HttpMethod method, String path, String token) {
        return http.method(method).uri(URI.create("http://localhost:" + port + path))
                .headers(headers -> headers.setBearerAuth(token))
                .exchange();
    }

    RestTestClient.ResponseSpec get(String path, String token) {
        return call(HttpMethod.GET, path, token, null);
    }

    RestTestClient.ResponseSpec put(String path, String token, String body) {
        return call(HttpMethod.PUT, path, token, body);
    }

    RestTestClient.ResponseSpec post(String path, String token, String body) {
        return call(HttpMethod.POST, path, token, body);
    }

    static RestTestClient.BodyContentSpec expectProblem(RestTestClient.ResponseSpec response, HttpStatus status) {
        return response.expectStatus().isEqualTo(status)
                .expectHeader().contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .expectBody()
                .jsonPath("$.status").isEqualTo(status.value())
                .jsonPath("$.title").isEqualTo(status.getReasonPhrase())
                .jsonPath("$.trace").doesNotExist();
    }

    /** The body of a change, with the version that the administrator saw. */
    static String withVersion(String body, int version) {
        return body.stripTrailing().replaceFirst("}$", ", \"version\": " + version + "}");
    }

    static String requester() {
        return KEYCLOAK.token(UUID.randomUUID(), "Test Requester", "requester");
    }

    static String agent() {
        return KEYCLOAK.token(UUID.randomUUID(), "Test Agent", "agent");
    }

    static String admin() {
        return KEYCLOAK.token(UUID.randomUUID(), "Test Admin", "admin");
    }
}
