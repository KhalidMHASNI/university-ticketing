package io.github.khalidmhasni.ticketing.ticket;

import java.time.OffsetDateTime;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonUnwrapped;

import io.github.khalidmhasni.ticketing.attachment.Attachment;
import io.github.khalidmhasni.ticketing.entity.Entity;
import io.github.khalidmhasni.ticketing.service.Point;
import io.github.khalidmhasni.ticketing.user.Person;

/**
 * A ticket as one caller sees it: the allowed statuses, the messages, the history, the files and the links depend on
 * their role. The main ticket may be null.
 */
public record TicketDetail(@JsonUnwrapped Ticket ticket, String description, List<Status> allowedStatuses,
        List<Message> messages, List<HistoryEntry> history, List<Attachment> attachments, Rating rating,
        LinkedTicket mainTicket, List<LinkedTicket> linkedTickets, List<Point> servicePoints) {

    public record Message(long id, Person author, boolean fromStaff, String body, List<Point> points,
            boolean internal, OffsetDateTime createdAt) {
    }

    public record LinkedTicket(long number, String subject, Status status, Entity entity) {
    }

    public record HistoryEntry(long id, Person actor, Type type, String from, String to, OffsetDateTime at) {

        public enum Type {
            CREATED, STATUS, ASSIGNEE, CATEGORY, PRIORITY, LINKED, UNLINKED, NEEDED_ON
        }
    }
}
