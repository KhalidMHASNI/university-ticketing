package io.github.khalidmhasni.ticketing.ticket;

import java.util.List;
import java.util.Objects;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import io.github.khalidmhasni.ticketing.attachment.AttachmentRepository;
import io.github.khalidmhasni.ticketing.notification.Notification;
import io.github.khalidmhasni.ticketing.notification.NotificationRepository;
import io.github.khalidmhasni.ticketing.service.ServiceRepository;
import io.github.khalidmhasni.ticketing.ticket.TicketController.Classification;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewMessage;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewRating;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewTicket;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail.HistoryEntry;
import io.github.khalidmhasni.ticketing.user.UserRepository;

@Service
public class TicketService {

    private static final int PAGE_SIZE = 20;

    private final TicketRepository tickets;
    private final UserRepository users;
    private final NotificationRepository notifications;
    private final AttachmentRepository attachments;
    private final ServiceRepository services;

    TicketService(TicketRepository tickets, UserRepository users, NotificationRepository notifications,
            AttachmentRepository attachments, ServiceRepository services) {
        this.tickets = tickets;
        this.users = users;
        this.notifications = notifications;
        this.attachments = attachments;
        this.services = services;
    }

    TicketPage list(Caller caller, TicketFilter filter, int page) {
        if (!caller.isStaff() && caller.entityId() == null) {
            return new TicketPage(List.of(), page, 0, 0);
        }
        var total = tickets.count(caller, filter);
        return new TicketPage(tickets.findPage(caller, filter, PAGE_SIZE, (long) page * PAGE_SIZE),
                page, (int) Math.ceilDiv(total, PAGE_SIZE), total);
    }

    public TicketDetail get(Caller caller, long number) {
        return detail(caller, findVisible(caller, number));
    }

    @Transactional
    TicketDetail create(Caller caller, NewTicket ticket) {
        if (ticket.serviceId() != null && !services.isActive(ticket.serviceId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown service");
        }
        tickets.keepCalendar();
        var number = tickets.create(caller.id(), ticket).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not attached to an entity yet"));
        tickets.updateDueDate(number);
        tickets.addHistory(number, caller.id(), HistoryEntry.Type.CREATED, null, Status.NEW.name());
        notifications.add(Notification.Type.NEW_TICKET, number, caller.id());
        return get(caller, number);
    }

    @Transactional
    TicketDetail addMessage(Caller caller, long number, NewMessage message) {
        // Checked before the lookup: the answer must not depend on whether the ticket exists.
        if (message.internal() && !caller.isStaff()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Internal notes are for agents");
        }
        var ticket = lockVisible(caller, number);
        rejectIfClosed(ticket);
        tickets.addMessage(number, caller.id(), message);
        if (!caller.isStaff() && ticket.status() == Status.WAITING) {
            changeStatus(caller, ticket, Status.IN_PROGRESS);
        } else if (!message.internal()) {
            tickets.touch(number);
        }
        notifications.add(message.internal() ? Notification.Type.INTERNAL_NOTE : Notification.Type.REPLY,
                number, caller.id());
        return get(caller, number);
    }

    @Transactional
    TicketDetail setStatus(Caller caller, long number, Status status, Integer expectedVersion) {
        var ticket = lockVisible(caller, number);
        rejectIfOutdated(ticket, expectedVersion);
        if (!ticket.status().nextFor(caller.role()).contains(status)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "The ticket cannot go from %s to %s".formatted(ticket.status(), status));
        }
        changeStatus(caller, ticket, status);
        notifications.add(Notification.Type.STATUS, number, caller.id());
        return get(caller, number);
    }

    @Transactional
    TicketDetail setAssignee(Caller caller, long number, UUID assigneeId, Integer expectedVersion) {
        var ticket = lockVisible(caller, number);
        rejectIfOutdated(ticket, expectedVersion);
        rejectIfClosed(ticket);
        var current = ticket.assignee();
        if (!Objects.equals(assigneeId, current == null ? null : current.id())) {
            var assignee = assigneeId == null ? null : users.findAgents().stream()
                    .filter(agent -> agent.id().equals(assigneeId))
                    .findFirst()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown agent"));
            tickets.setAssignee(number, assigneeId);
            tickets.addHistory(number, caller.id(), HistoryEntry.Type.ASSIGNEE,
                    current == null ? null : current.name(), assignee == null ? null : assignee.name());
            notifications.add(Notification.Type.ASSIGNED, number, caller.id());
        }
        return get(caller, number);
    }

    @Transactional
    TicketDetail setClassification(Caller caller, long number, Classification change) {
        var ticket = lockVisible(caller, number);
        rejectIfOutdated(ticket, change.version());
        rejectIfClosed(ticket);
        var newCategory = change.category() != ticket.category();
        var newPriority = change.priority() != ticket.priority();
        if (newCategory || newPriority) {
            tickets.setClassification(number, change.category(), change.priority());
        }
        if (newCategory) {
            tickets.addHistory(number, caller.id(), HistoryEntry.Type.CATEGORY,
                    ticket.category().name(), change.category().name());
        }
        if (newPriority) {
            tickets.updateDueDate(number);
            tickets.addHistory(number, caller.id(), HistoryEntry.Type.PRIORITY,
                    ticket.priority().name(), change.priority().name());
        }
        return get(caller, number);
    }

    @Transactional
    TicketDetail rate(Caller caller, long number, NewRating rating) {
        var ticket = lockVisible(caller, number);
        if (!ticket.requester().id().equals(caller.id())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the person who opened a ticket may rate it");
        }
        if (ticket.status() != Status.RESOLVED && ticket.status() != Status.CLOSED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The ticket is not resolved yet");
        }
        tickets.setRating(number, rating);
        return get(caller, number);
    }

    /** For a change made by another package, in its transaction: the ticket stays open until that ends. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void lockOpen(Caller caller, long number) {
        rejectIfClosed(lockVisible(caller, number));
    }

    public void touch(long number) {
        tickets.touch(number);
    }

    private void changeStatus(Caller caller, Ticket ticket, Status status) {
        if (ticket.status() == Status.WAITING) {
            tickets.addWaitingTime(ticket.number());
            tickets.updateDueDate(ticket.number());
        } else if (ticket.status() == Status.RESOLVED && status == Status.IN_PROGRESS) {
            tickets.restartPeriod(ticket.number());
            tickets.updateDueDate(ticket.number());
        }
        tickets.setStatus(ticket.number(), status);
        tickets.addHistory(ticket.number(), caller.id(), HistoryEntry.Type.STATUS,
                ticket.status().name(), status.name());
    }

    /** Changes to one ticket wait for each other, so each one is checked against the result of the one before. */
    private Ticket lockVisible(Caller caller, long number) {
        // Checked twice: before, so that a stranger never waits for the lock; after, to read the latest state.
        findVisible(caller, number);
        tickets.keepCalendar();
        tickets.lock(number);
        return findVisible(caller, number);
    }

    public Ticket findVisible(Caller caller, long number) {
        return tickets.find(number)
                .filter(caller::canSee)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown ticket"));
    }

    private TicketDetail detail(Caller caller, Ticket ticket) {
        var number = ticket.number();
        return new TicketDetail(ticket, tickets.findDescription(number), ticket.status().nextFor(caller.role()),
                tickets.findMessages(number, caller.isStaff()), tickets.findHistory(number),
                attachments.findAll(number, caller.isStaff()), tickets.findRating(number).orElse(null));
    }

    /** The expected version may be null: then the caller accepts whatever others changed. */
    private static void rejectIfOutdated(Ticket ticket, Integer expectedVersion) {
        if (expectedVersion != null && expectedVersion != ticket.version()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The ticket was changed by someone else");
        }
    }

    private static void rejectIfClosed(Ticket ticket) {
        if (ticket.status() == Status.CLOSED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The ticket is closed");
        }
    }
}
