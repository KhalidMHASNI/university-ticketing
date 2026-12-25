package io.github.khalidmhasni.ticketing.email;

import java.time.OffsetDateTime;
import java.util.UUID;

/** One to send. The address is null if nobody needs it any more. */
record Email(UUID recipientId, Type type, Long ticketNumber, OffsetDateTime createdAt, String address, String language) {

    enum Type {
        QUESTION, RESOLVED, ATTACHED
    }
}
