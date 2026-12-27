package io.github.khalidmhasni.ticketing.security;

import java.io.IOException;
import java.net.URI;
import java.util.List;
import java.util.Set;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.server.resource.BearerTokenErrors;
import org.springframework.security.oauth2.server.resource.OAuth2ProtectedResourceMetadata;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

import io.github.khalidmhasni.ticketing.error.Problems;
import io.github.khalidmhasni.ticketing.mcp.Assistant;

/**
 * What the role of the person does not decide: which tokens /mcp takes, and what an assistant may do with its scopes,
 * on every address. {@link io.github.khalidmhasni.ticketing.user.Role} makes it an agent at most.
 */
class AssistantAccess {

    private static final String METADATA = "/.well-known/oauth-protected-resource";
    private static final RequestMatcher ANY_METADATA = PathPatternRequestMatcher.pathPattern(METADATA + "/**");
    private static final RequestMatcher OUR_METADATA = PathPatternRequestMatcher.pathPattern(METADATA + "/mcp");
    private static final RequestMatcher MCP = PathPatternRequestMatcher.pathPattern("/mcp");
    private static final Set<String> READS = Set.of("GET", "HEAD");

    private final Settings settings;

    AssistantAccess(Settings settings) {
        this.settings = settings;
    }

    /** The public address of /mcp is configured: one taken from the request would be whatever its sender likes. */
    @ConfigurationProperties("app.assistants")
    record Settings(String enabled, URI url, String issuer) {

        Settings {
            // The MCP library knows only "true", Spring also "yes", "on" and "1": half of it would be switched on.
            if (!"true".equalsIgnoreCase(enabled) && !"false".equalsIgnoreCase(enabled)) {
                throw new IllegalArgumentException("SPRING_AI_MCP_SERVER_ENABLED must be true or false");
            }
            if (Boolean.parseBoolean(enabled) && (url == null || !url.isAbsolute())) {
                throw new IllegalArgumentException("MCP_URL must be the whole public address of /mcp");
            }
        }

        boolean on() {
            return Boolean.parseBoolean(enabled);
        }
    }

    boolean isMcp(HttpServletRequest request) {
        return settings.on() && MCP.matches(request);
    }

    /** Where an assistant reads how to sign in. */
    String metadataUrl() {
        return settings.url().resolve(METADATA + "/mcp").toString();
    }

    void describe(OAuth2ProtectedResourceMetadata.Builder metadata) {
        metadata.resource(settings.url().toString())
                .authorizationServer(settings.issuer())
                .scopes(scopes -> scopes.addAll(List.of(Assistant.READ, Assistant.WRITE)))
                .tlsClientCertificateBoundAccessTokens(false);
    }

    /** Spring Security describes itself on every address below this one, whether there is an MCP server or not. */
    OncePerRequestFilter hideOtherMetadata() {
        return new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                    throws ServletException, IOException {
                if (ANY_METADATA.matches(request) && !(settings.on() && OUR_METADATA.matches(request))) {
                    Problems.write(response, HttpStatus.NOT_FOUND);
                } else {
                    chain.doFilter(request, response);
                }
            }
        };
    }

    OncePerRequestFilter checkToken(AuthenticationEntryPoint unauthorized) {
        return new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                    throws ServletException, IOException {
                if (!(SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken authentication)) {
                    chain.doFilter(request, response);
                    return;
                }
                var token = authentication.getToken();
                if (!Assistant.isMeantBy(token)) {
                    if (isMcp(request)) {
                        unauthorized.commence(request, response, new OAuth2AuthenticationException(
                                BearerTokenErrors.invalidToken("The token is not for assistants")));
                    } else {
                        chain.doFilter(request, response);
                    }
                    return;
                }
                // Every message to /mcp is a POST. If a tool changes something, it comes by here again on its way to /api.
                var scope = isMcp(request) || READS.contains(request.getMethod()) ? Assistant.READ : Assistant.WRITE;
                if (Assistant.hasScope(token, scope)) {
                    chain.doFilter(request, response);
                } else {
                    response.setHeader(HttpHeaders.WWW_AUTHENTICATE,
                            "Bearer error=\"insufficient_scope\", scope=\"%s\", resource_metadata=\"%s\""
                                    .formatted(scope, metadataUrl()));
                    Problems.write(response, HttpStatus.FORBIDDEN);
                }
            }
        };
    }
}
