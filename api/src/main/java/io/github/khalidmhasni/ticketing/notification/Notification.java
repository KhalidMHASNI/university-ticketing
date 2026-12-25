package io.github.khalidmhasni.ticketing.notification;

import java.time.OffsetDateTime;

import io.github.khalidmhasni.ticketing.user.Person;

/** The actor is null for OVERDUE. */
public record Notification(long id, Type type, long ticketNumber, String subject, Person actor, OffsetDateTime at,
        boolean read) {

    public enum Type {
        NEW_TICKET, OPENED_FOR_YOU, ASSIGNED, REPLY, INTERNAL_NOTE, STATUS, OVERDUE
    }
}
