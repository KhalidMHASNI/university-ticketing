package io.github.khalidmhasni.ticketing.mcp;

import java.io.IOException;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.Semaphore;
import java.util.function.Function;

import io.modelcontextprotocol.spec.McpSchema.CallToolResult;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.databind.JsonNode;

/**
 * Calls /api of this same server over HTTP, with the token that came with the call of the tool. So the rules of
 * SecurityConfig, the limits and the audit log hold for assistants without being written a second time.
 */
@Component
@ConditionalOnBooleanProperty("spring.ai.mcp.server.enabled")
class ApiClient {

    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(1);

    /** Longer than the database may take for a statement. */
    private static final Duration READ_TIMEOUT = Duration.ofSeconds(20);

    private final RestClient http;
    private final Environment environment;

    /**
     * Each call waits on one thread of Tomcat for another one. If calls could hold them all, none would be left to
     * answer them.
     */
    private final Semaphore calls;

    ApiClient(Environment environment, @Value("${server.tomcat.threads.max}") int threads) {
        this.environment = environment;
        calls = new Semaphore(threads / 5);
        // No proxy: the token must not leave this computer.
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .proxy(HttpClient.Builder.NO_PROXY).connectTimeout(CONNECT_TIMEOUT).build());
        factory.setReadTimeout(READ_TIMEOUT);
        http = RestClient.builder().requestFactory(factory).build();
    }

    /** What the API said: a body, or else the error. */
    record Answer(JsonNode body, String error) {

        CallToolResult show(Function<JsonNode, JsonNode> compact) {
            return CallToolResult.builder().isError(error != null)
                    .addTextContent(error != null ? error : compact.apply(body).toString()).build();
        }
    }

    /** Null values are left out. */
    Answer get(String path, Map<String, Object> parameters) {
        return call(HttpMethod.GET, path, parameters, null);
    }

    Answer send(HttpMethod method, String path, Map<String, Object> body) {
        return call(method, path, Map.of(), body);
    }

    static Jwt token() {
        return (Jwt) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    private Answer call(HttpMethod method, String path, Map<String, Object> parameters, Map<String, Object> body) {
        var uri = UriComponentsBuilder.fromUriString("http://127.0.0.1")
                .port(environment.getRequiredProperty("local.server.port")).path(path);
        parameters.forEach((name, value) -> {
            if (value != null) {
                uri.queryParam(name, "{" + name + "}");
            }
        });
        var request = http.method(method)
                .uri(uri.encode().buildAndExpand(parameters).toUri())
                .headers(headers -> {
                    headers.setBearerAuth(token().getTokenValue());
                    headers.set("X-Request-Id", MDC.get("requestId"));
                });
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).body(body);
        }
        if (!calls.tryAcquire()) {
            return error("503 Service Unavailable: too many assistants at the same time. Try again in some seconds.");
        }
        try {
            return request.exchange((sent, response) -> response.getStatusCode().isError()
                    ? error(reason(response)) : new Answer(response.bodyTo(JsonNode.class), null));
        } catch (RestClientException exception) {
            // Its message has the internal address.
            return error("No answer. A change may have been made all the same: look at the ticket before you try again.");
        } finally {
            calls.release();
        }
    }

    static Answer error(String text) {
        return new Answer(null, text);
    }

    private static String reason(RestClient.RequestHeadersSpec.ConvertibleClientHttpResponse response)
            throws IOException {
        var problem = response.bodyTo(JsonNode.class);
        var reason = response.getStatusCode().value() + " " + problem.path("title").asString("");
        if (isMissingScope(response)) {
            return reason + ": this connection may only read. For changes, the person has to connect again and allow them.";
        }
        var wait = response.getHeaders().getFirst(HttpHeaders.RETRY_AFTER);
        return reason + (problem.hasNonNull("detail") ? ": " + problem.path("detail").asString() : "")
                + (wait == null ? "" : ". Try again in " + wait + " seconds.");
    }

    private static boolean isMissingScope(ClientHttpResponse response) {
        var challenge = response.getHeaders().getFirst(HttpHeaders.WWW_AUTHENTICATE);
        return challenge != null && challenge.contains("insufficient_scope");
    }
}
