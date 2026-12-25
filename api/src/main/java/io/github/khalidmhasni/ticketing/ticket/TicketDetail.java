package io.github.khalidmhasni.ticketing.ticket;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonUnwrapped;

import io.github.khalidmhasni.ticketing.attachment.Attachment;
import io.github.khalidmhasni.ticketing.entity.Entity;
import io.github.khalidmhasni.ticketing.service.Point;
import io.github.khalidmhasni.ticketing.user.Person;

/**
 * A ticket as one caller sees it: the allowed statuses, the messages, the history, the files and the links depend on
 * their role. The main ticket may be null, and so may the day on which it closes by itself.
 */
public record TicketDetail(@JsonUnwrapped Ticket ticket, String description, List<Status> allowedStatuses,
        List<Message> messages, List<HistoryEntry> history, List<Attachment> attachments, Rating rating,
        LinkedTicket mainTicket, List<LinkedTicket> linkedTickets, List<Point> servicePoints, LocalDate closesOn) {

    public record Message(long id, Person author, boolean fromStaff, String body, List<Point> points,
            boolean internal, OffsetDateTime createdAt) {
    }

    public record LinkedTicket(long number, String subject, Status status, Entity entity) {
    }

    /** The actor is null for what happened by itself. */
    public record HistoryEntry(long id, Person actor, Type type, String from, String to, OffsetDateTime at) {

        public enum Type {
            CREATED, STATUS, ASSIGNEE, CATEGORY, PRIORITY, LINKED, UNLINKED, NEEDED_ON,
            FILE_DELETED, INTERNAL_FILE_DELETED, REMINDED, CLOSING
        }
    }
}
