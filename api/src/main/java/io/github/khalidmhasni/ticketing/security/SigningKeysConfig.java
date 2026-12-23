package io.github.khalidmhasni.ticketing.security;

import java.net.URL;
import java.time.Duration;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.jwk.source.JWKSourceBuilder;
import com.nimbusds.jose.proc.JWSVerificationKeySelector;
import com.nimbusds.jose.proc.SecurityContext;
import com.nimbusds.jose.util.DefaultResourceRetriever;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.security.oauth2.server.resource.autoconfigure.JwkSetUriJwtDecoderBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Keycloak's signing keys. Spring's own source queues all requests behind one slow answer and never drops old keys. */
@Configuration(proxyBeanMethods = false)
class SigningKeysConfig {

    private static final long KEEP_DURING_OUTAGE = Duration.ofHours(1).toMillis();
    private static final long REFRESH_AFTER = Duration.ofMinutes(5).toMillis();
    private static final long MAX_WAIT = 3000;
    private static final int CONNECT_TIMEOUT = 1000;
    private static final int READ_TIMEOUT = 2000;

    /** A token signed with an unknown key asks for the keys again, at most twice in this time. */
    private static final long MIN_INTERVAL = Duration.ofSeconds(10).toMillis();

    @Bean
    JWKSource<SecurityContext> signingKeys(
            @Value("${spring.security.oauth2.resourceserver.jwt.jwk-set-uri}") URL url) {
        // Refreshed in the background, so that known keys never wait for Keycloak.
        return JWKSourceBuilder.create(url, new DefaultResourceRetriever(
                        CONNECT_TIMEOUT, READ_TIMEOUT, JWKSourceBuilder.DEFAULT_HTTP_SIZE_LIMIT))
                .cache(KEEP_DURING_OUTAGE, MAX_WAIT)
                .refreshAheadCache(KEEP_DURING_OUTAGE - REFRESH_AFTER, false)
                .rateLimited(MIN_INTERVAL)
                .build();
    }

    @Bean
    JwkSetUriJwtDecoderBuilderCustomizer useSigningKeys(JWKSource<SecurityContext> signingKeys) {
        return decoder -> decoder.jwtProcessorCustomizer(processor -> processor.setJWSKeySelector(
                new JWSVerificationKeySelector<>(JWSAlgorithm.RS256, signingKeys)));
    }
}
