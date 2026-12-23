package io.github.khalidmhasni.ticketing.security;

import java.io.IOException;
import java.util.List;

import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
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
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.access.intercept.AuthorizationFilter;

import io.github.khalidmhasni.ticketing.user.Role;
import io.github.khalidmhasni.ticketing.user.UserRepository;

@Configuration(proxyBeanMethods = false)
class SecurityConfig {

    private static final String REQUESTER = Role.REQUESTER.name();
    private static final String AGENT = Role.AGENT.name();
    private static final String ADMIN = Role.ADMIN.name();

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, UserRepository users) throws Exception {
        return http
                // Only bearer tokens are accepted, never cookies, so there is no request to forge.
                .csrf(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(requests -> requests
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers(HttpMethod.GET, "/actuator/health/liveness", "/actuator/health/readiness")
                        .permitAll()
                        .requestMatchers("/actuator/**").denyAll()
                        .requestMatchers(HttpMethod.GET, "/api/entities").hasAnyRole(REQUESTER, AGENT, ADMIN)
                        .requestMatchers("/api/entities/**", "/api/users/**").hasRole(ADMIN)
                        .requestMatchers(HttpMethod.GET, "/api/settings/**").hasAnyRole(AGENT, ADMIN)
                        .requestMatchers("/api/settings/**").hasRole(ADMIN)
                        .requestMatchers("/api/agents").hasAnyRole(AGENT, ADMIN)
                        .requestMatchers(HttpMethod.POST, "/api/tickets").hasRole(REQUESTER)
                        .requestMatchers("/api/tickets/export", "/api/tickets/*/assignee", "/api/tickets/*/classification")
                        .hasAnyRole(AGENT, ADMIN)
                        .requestMatchers("/api/tickets/**").hasAnyRole(REQUESTER, AGENT, ADMIN)
                        .requestMatchers(HttpMethod.GET, "/api/templates").hasAnyRole(AGENT, ADMIN)
                        .requestMatchers(HttpMethod.GET, "/api/announcements", "/api/articles")
                        .hasAnyRole(REQUESTER, AGENT, ADMIN)
                        .requestMatchers("/api/templates/**", "/api/announcements/**", "/api/articles/**").hasRole(ADMIN)
                        .anyRequest().hasAnyRole(REQUESTER, AGENT, ADMIN))
                .oauth2ResourceServer(server -> server
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(authenticationConverter()))
                        .authenticationEntryPoint(unauthorized()))
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint(unauthorized())
                        .accessDeniedHandler(forbidden()))
                .addFilterBefore(new ProfileFilter(users), AuthorizationFilter.class)
                .build();
    }

    /** Profiles are keyed by the subject. Spring Boot adds this check to those on issuer, audience and dates. */
    @Bean
    OAuth2TokenValidator<Jwt> subjectIsUuid() {
        return new JwtClaimValidator<String>("sub", subject ->
                subject != null && subject.matches("\\p{XDigit}{8}(-\\p{XDigit}{4}){3}-\\p{XDigit}{12}"));
    }

    private static JwtAuthenticationConverter authenticationConverter() {
        var converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(token -> Role.of(token)
                .map(role -> List.<GrantedAuthority>of(new SimpleGrantedAuthority("ROLE_" + role)))
                .orElse(List.of()));
        return converter;
    }

    private static AuthenticationEntryPoint unauthorized() {
        var bearer = new BearerTokenAuthenticationEntryPoint();
        return (request, response, exception) -> {
            bearer.commence(request, response, exception);
            writeProblem(response, HttpStatus.UNAUTHORIZED);
        };
    }

    private static AccessDeniedHandler forbidden() {
        return (request, response, exception) -> writeProblem(response, HttpStatus.FORBIDDEN);
    }

    private static void writeProblem(HttpServletResponse response, HttpStatus status) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.getOutputStream().print("""
                {"title":"%s","status":%d}""".formatted(status.getReasonPhrase(), status.value()));
    }
}
