package io.github.khalidmhasni.ticketing.attachment;

import java.time.OffsetDateTime;
import java.util.UUID;

import io.github.khalidmhasni.ticketing.user.Person;

/** What is known about a file; its content is only read by a download. */
public record Attachment(UUID id, String fileName, String contentType, long size, Person author, boolean internal,
        OffsetDateTime createdAt) {
}
