package io.github.khalidmhasni.ticketing.security;

import java.time.Clock;
import java.util.HashMap;
import java.util.Map;

/**
 * Counts per key and per minute of the clock.
 * shortcut: counted in each replica, so N replicas allow N times the limit; count in a shared store when that matters.
 */
class RateLimiter {

    /** Keys beyond this many in one minute share one count, so that memory stays bounded. */
    static final int MAX_KEYS = 10_000;

    private final int limit;
    private final Clock clock;
    private final Map<String, Integer> counts = new HashMap<>();
    private long minute;

    RateLimiter(int limit, Clock clock) {
        this.limit = limit;
        this.clock = clock;
    }

    /** Returns 0 if the request is allowed, or else the seconds to wait. */
    synchronized long secondsToWait(String key) {
        var now = clock.instant().getEpochSecond();
        if (now / 60 != minute) {
            minute = now / 60;
            counts.clear();
        }
        var counted = counts.size() < MAX_KEYS || counts.containsKey(key) ? key : "others";
        return counts.merge(counted, 1, (count, one) -> Math.min(count + one, limit + 1)) > limit ? 60 - now % 60 : 0;
    }
}
