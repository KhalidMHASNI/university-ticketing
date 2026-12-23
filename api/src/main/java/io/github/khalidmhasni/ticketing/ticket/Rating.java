package io.github.khalidmhasni.ticketing.ticket;

import java.time.OffsetDateTime;

/** The comment may be null. */
public record Rating(int score, String comment, OffsetDateTime at) {
}
