package io.github.khalidmhasni.ticketing.security;

import jakarta.validation.constraints.Min;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** Requests per minute, except for the last two: requests of one user at the same moment. */
@Validated
@ConfigurationProperties("app.rate-limit")
record RateLimits(@Min(1) int perUser, @Min(1) int costlyPerUser, @Min(1) int perAddress, @Min(1) int concurrentPerUser,
        @Min(1) int concurrentBodiesPerUser) {
}
