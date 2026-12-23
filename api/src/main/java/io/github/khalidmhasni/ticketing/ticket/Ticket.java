package io.github.khalidmhasni.ticketing.ticket;

import java.time.OffsetDateTime;

import io.github.khalidmhasni.ticketing.entity.Entity;
import io.github.khalidmhasni.ticketing.service.ServiceSummary;
import io.github.khalidmhasni.ticketing.user.Person;

/** The service and the assignee may be null; resolvedAt is null until the ticket is resolved. */
public record Ticket(long number, int version, Entity entity, ServiceSummary service, Category category, Priority priority,
        Status status, String subject, Person requester, Person assignee, OffsetDateTime createdAt, OffsetDateTime updatedAt,
        OffsetDateTime dueAt, boolean overdue, OffsetDateTime resolvedAt) {
}
