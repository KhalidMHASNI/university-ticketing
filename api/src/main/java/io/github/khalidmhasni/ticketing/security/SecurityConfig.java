package io.github.khalidmhasni.ticketing.security;

import java.time.Clock;
import java.util.List;
import java.util.Objects;

import jakarta.servlet.DispatcherType;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.security.autoconfigure.actuate.web.servlet.EndpointRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.web.BearerTokenAuthenticationEntryPoint;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.header.HeaderWriterFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;

import io.github.khalidmhasni.ticketing.error.Problems;
import io.github.khalidmhasni.ticketing.mcp.Assistant;
import io.github.khalidmhasni.ticketing.user.Role;
import io.github.khalidmhasni.ticketing.user.UserRepository;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties({RateLimits.class, AssistantAccess.Settings.class})
class SecurityConfig {

    private static final String REQUESTER = Role.REQUESTER.name();
    private static final String AGENT = Role.AGENT.name();
    private static final String ADMIN = Role.ADMIN.name();

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, UserRepository users, RateLimits limits,
            AssistantAccess.Settings assistantSettings) throws Exception {
        var clock = Clock.systemUTC();
        var assistants = new AssistantAccess(assistantSettings);
        var unauthorized = unauthorized(new RateLimiter(limits.perAddress(), clock), assistants);
        return http
                // Only bearer tokens are accepted, never cookies, so there is no request to forge.
                .csrf(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(headers -> headers
                        .contentSecurityPolicy(csp -> csp.policyDirectives("default-src 'none'; frame-ancestors 'none'"))
                        .referrerPolicy(referrer -> referrer.policy(ReferrerPolicy.NO_REFERRER)))
                .authorizeHttpRequests(requests -> requests
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        // Only matches on the management port, which must not be reachable from outside.
                        .requestMatchers(EndpointRequest.toAnyEndpoint()).permitAll()
                        .requestMatchers(HttpMethod.GET, "/livez", "/readyz").permitAll()
                        .requestMatchers("/api/audit", "/api/setup", "/api/article-proposals/**", "/api/article-feedback",
                                "/api/workload/**")
                        .hasRole(ADMIN)
                        .requestMatchers(HttpMethod.POST, "/api/missed-searches").hasAnyRole(REQUESTER, AGENT, ADMIN)
                        .requestMatchers("/api/missed-searches/**").hasRole(ADMIN)
                        .requestMatchers("/api/articles/*/feedback").hasAnyRole(REQUESTER, AGENT, ADMIN)
                        // Spring MVC answers HEAD wherever it answers GET, and most rules below only name GET.
                        .requestMatchers(HttpMethod.HEAD, "/api/entities", "/api/services", "/api/announcements",
                                "/api/articles", "/api/calendar")
                        .hasAnyRole(REQUESTER, AGENT, ADMIN)
                        .requestMatchers(HttpMethod.HEAD, "/api/templates", "/api/settings/**").hasAnyRole(AGENT, ADMIN)
                        .requestMatchers(HttpMethod.GET, "/api/entities").hasAnyRole(REQUESTER, AGENT, ADMIN)
                        .requestMatchers("/api/entities/**", "/api/users/**").hasRole(ADMIN)
                        .requestMatchers(HttpMethod.GET, "/api/calendar").hasAnyRole(REQUESTER, AGENT, ADMIN)
                        .requestMatchers("/api/calendar/**").hasRole(ADMIN)
                        .requestMatchers(HttpMethod.GET, "/api/settings/**").hasAnyRole(AGENT, ADMIN)
                        .requestMatchers("/api/settings/**").hasRole(ADMIN)
                        .requestMatchers("/api/agents", "/api/requesters/**").hasAnyRole(AGENT, ADMIN)
                        .requestMatchers(HttpMethod.POST, "/api/tickets").hasRole(REQUESTER)
                        .requestMatchers("/api/tickets/export", "/api/tickets/*/assignee", "/api/tickets/*/classification",
                                "/api/tickets/*/needed-on", "/api/tickets/*/linked", "/api/tickets/*/main",
                                "/api/tickets/*/article-draft", "/api/tickets/*/article-proposal")
                        .hasAnyRole(AGENT, ADMIN)
                        .requestMatchers("/api/tickets/**").hasAnyRole(REQUESTER, AGENT, ADMIN)
                        .requestMatchers(HttpMethod.GET, "/api/templates").hasAnyRole(AGENT, ADMIN)
                        .requestMatchers(HttpMethod.GET, "/api/announcements", "/api/articles")
                        .hasAnyRole(REQUESTER, AGENT, ADMIN)
                        .requestMatchers(HttpMethod.GET, "/api/services").hasAnyRole(REQUESTER, AGENT, ADMIN)
                        .requestMatchers("/api/services/**").hasRole(ADMIN)
                        .requestMatchers(HttpMethod.POST, "/api/announcements/*/tickets").hasRole(REQUESTER)
                        .requestMatchers("/api/templates/**", "/api/announcements/**", "/api/articles/**").hasRole(ADMIN)
                        .anyRequest().hasAnyRole(REQUESTER, AGENT, ADMIN))
                .oauth2ResourceServer(server -> server
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(authenticationConverter()))
                        .protectedResourceMetadata(metadata ->
                                metadata.protectedResourceMetadataCustomizer(assistants::describe))
                        .authenticationEntryPoint(unauthorized))
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint(unauthorized)
                        .accessDeniedHandler(forbidden()))
                .addFilterAfter(assistants.hideOtherMetadata(), HeaderWriterFilter.class)
                .addFilterAfter(new RateLimitFilter(limits, clock), BearerTokenAuthenticationFilter.class)
                .addFilterAfter(assistants.checkToken(unauthorized), RateLimitFilter.class)
                .addFilterBefore(new ProfileFilter(users), AuthorizationFilter.class)
                .build();
    }

    /** Profiles are keyed by the subject. Spring Boot adds this check to those on issuer, audience and dates. */
    @Bean
    OAuth2TokenValidator<Jwt> subjectIsUuid() {
        return new JwtClaimValidator<String>("sub", subject ->
                subject != null && subject.matches("\\p{XDigit}{8}(-\\p{XDigit}{4}){3}-\\p{XDigit}{12}"));
    }

    /** By default a token without an end would be valid forever. */
    @Bean
    OAuth2TokenValidator<Jwt> expiryIsRequired() {
        return new JwtClaimValidator<>("exp", Objects::nonNull);
    }

    /** While there is no MCP server, a token for it is good for nothing. */
    @Bean
    OAuth2TokenValidator<Jwt> assistantsAreAllowed(AssistantAccess.Settings assistants) {
        return new JwtClaimValidator<List<String>>("aud", audience ->
                assistants.enabled() || audience != null && !audience.contains(Assistant.AUDIENCE));
    }

    private static JwtAuthenticationConverter authenticationConverter() {
        var converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(token -> Role.of(token)
                .map(role -> List.<GrantedAuthority>of(new SimpleGrantedAuthority("ROLE_" + role)))
                .orElse(List.of()));
        return converter;
    }

    private static AuthenticationEntryPoint unauthorized(RateLimiter addresses, AssistantAccess assistants) {
        var bearer = new BearerTokenAuthenticationEntryPoint();
        var forMcp = new BearerTokenAuthenticationEntryPoint();
        forMcp.setResourceMetadataParameterResolver(request -> assistants.metadataUrl());
        return (request, response, exception) -> {
            // Only here, so that bad tokens from an address never block the good ones, such as through the web app.
            var wait = addresses.secondsToWait(request.getRemoteAddr());
            if (wait > 0) {
                Problems.write(response, HttpStatus.TOO_MANY_REQUESTS, wait);
                return;
            }
            if (assistants.isMcp(request)) {
                forMcp.commence(request, response, exception);
                response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "%s, scope=\"%s %s\"".formatted(
                        response.getHeader(HttpHeaders.WWW_AUTHENTICATE), Assistant.READ, Assistant.WRITE));
            } else {
                bearer.commence(request, response, exception);
            }
            Problems.write(response, HttpStatus.UNAUTHORIZED);
        };
    }

    private static AccessDeniedHandler forbidden() {
        return (request, response, exception) -> Problems.write(response, HttpStatus.FORBIDDEN);
    }
}
