package io.github.khalidmhasni.ticketing.security;

import java.net.URL;
import java.time.Duration;
import java.util.concurrent.Semaphore;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.KeySourceException;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.source.JWKSetBasedJWKSource;
import com.nimbusds.jose.jwk.source.JWKSetCacheRefreshEvaluator;
import com.nimbusds.jose.jwk.source.JWKSetSource;
import com.nimbusds.jose.jwk.source.JWKSetSourceWrapper;
import com.nimbusds.jose.jwk.source.JWKSetUnavailableException;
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
    private static final int MAX_WAITING = 20;
    private static final int CONNECT_TIMEOUT = 1000;
    private static final int READ_TIMEOUT = 2000;

    /** A token signed with an unknown key asks for the keys again, at most twice in this time. */
    private static final long MIN_INTERVAL = Duration.ofSeconds(10).toMillis();

    @Bean
    JWKSource<SecurityContext> signingKeys(
            @Value("${spring.security.oauth2.resourceserver.jwt.jwk-set-uri}") URL url) {
        // Refreshed in the background, so that known keys never wait for Keycloak.
        var keys = JWKSourceBuilder.create(url, new DefaultResourceRetriever(
                        CONNECT_TIMEOUT, READ_TIMEOUT, JWKSourceBuilder.DEFAULT_HTTP_SIZE_LIMIT))
                .cache(KEEP_DURING_OUTAGE, MAX_WAIT)
                .refreshAheadCache(KEEP_DURING_OUTAGE - REFRESH_AFTER, false)
                .rateLimited(MIN_INTERVAL)
                .build();
        return new JWKSetBasedJWKSource<>(new FewWaiting(((JWKSetBasedJWKSource<SecurityContext>) keys).getJWKSetSource()));
    }

    @Bean
    JwkSetUriJwtDecoderBuilderCustomizer useSigningKeys(JWKSource<SecurityContext> signingKeys) {
        return decoder -> decoder.jwtProcessorCustomizer(processor -> processor.setJWSKeySelector(
                new JWSVerificationKeySelector<>(JWSAlgorithm.RS256, signingKeys)));
    }

    /** Anyone can send tokens with unknown keys. While Keycloak is silent, those must not hold every thread. */
    private static class FewWaiting extends JWKSetSourceWrapper<SecurityContext> {

        private final Semaphore waiting = new Semaphore(MAX_WAITING);
        private volatile boolean loaded;

        FewWaiting(JWKSetSource<SecurityContext> source) {
            super(source);
        }

        @Override
        public JWKSet getJWKSet(JWKSetCacheRefreshEvaluator refresh, long now, SecurityContext context)
                throws KeySourceException {
            if (loaded && refresh == JWKSetCacheRefreshEvaluator.noRefresh()) {
                return getSource().getJWKSet(refresh, now, context);
            }
            if (!waiting.tryAcquire()) {
                throw new JWKSetUnavailableException("Too many requests are waiting for the signing keys");
            }
            try {
                var keys = getSource().getJWKSet(refresh, now, context);
                loaded = true;
                return keys;
            } finally {
                waiting.release();
            }
        }
    }
}
