package io.github.khalidmhasni.ticketing.ticket;

import java.time.OffsetDateTime;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonUnwrapped;

import io.github.khalidmhasni.ticketing.attachment.Attachment;
import io.github.khalidmhasni.ticketing.user.Person;

/** A ticket as one caller sees it: the allowed statuses, the messages and the files depend on their role. */
public record TicketDetail(@JsonUnwrapped Ticket ticket, String description, List<Status> allowedStatuses,
        List<Message> messages, List<HistoryEntry> history, List<Attachment> attachments, Rating rating) {

    public record Message(long id, Person author, String body, boolean internal, OffsetDateTime createdAt) {
    }

    public record HistoryEntry(long id, Person actor, Type type, String from, String to, OffsetDateTime at) {

        public enum Type {
            CREATED, STATUS, ASSIGNEE, CATEGORY, PRIORITY
        }
    }
}
