package io.github.khalidmhasni.ticketing.security;

import java.time.Clock;
import java.time.Instant;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class RateLimiterTest {

    private final Clock clock = mock(Clock.class);
    private final RateLimiter limiter = new RateLimiter(2, clock);

    @Test
    void eachKeyIsLimitedUntilTheNextMinute() {
        at("10:00:40");
        assertThat(limiter.secondsToWait("a")).isZero();
        assertThat(limiter.secondsToWait("a")).isZero();
        assertThat(limiter.secondsToWait("a")).isEqualTo(20);
        assertThat(limiter.secondsToWait("b")).isZero();

        at("10:01:00");
        assertThat(limiter.secondsToWait("a")).isZero();
    }

    @Test
    void keysBeyondTheMaximumShareOneCount() {
        at("10:00:00");
        for (int i = 0; i < RateLimiter.MAX_KEYS; i++) {
            limiter.secondsToWait("known" + i);
        }

        assertThat(limiter.secondsToWait("new1")).isZero();
        assertThat(limiter.secondsToWait("new2")).isZero();
        assertThat(limiter.secondsToWait("new3")).isPositive();
        assertThat(limiter.secondsToWait("known0")).isZero();
    }

    private void at(String time) {
        when(clock.instant()).thenReturn(Instant.parse("2026-01-01T" + time + "Z"));
    }
}
