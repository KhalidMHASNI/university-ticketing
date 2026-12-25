package io.github.khalidmhasni.ticketing.ticket;

import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.server.ResponseStatusException;

import io.github.khalidmhasni.ticketing.attachment.AttachmentRepository;
import io.github.khalidmhasni.ticketing.email.EmailRepository;
import io.github.khalidmhasni.ticketing.notification.Notification;
import io.github.khalidmhasni.ticketing.notification.NotificationRepository;
import io.github.khalidmhasni.ticketing.service.ServiceRepository;
import io.github.khalidmhasni.ticketing.ticket.RequesterController.RequesterDetail;
import io.github.khalidmhasni.ticketing.ticket.TicketController.Classification;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewMessage;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewRating;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewTicket;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail.HistoryEntry;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail.LinkedTicket;
import io.github.khalidmhasni.ticketing.ticket.TicketRepository.Refusal;
import io.github.khalidmhasni.ticketing.user.Person;
import io.github.khalidmhasni.ticketing.user.Requester;
import io.github.khalidmhasni.ticketing.user.UserRepository;

@Service
public class TicketService {

    private static final int PAGE_SIZE = 20;
    private static final Set<Status> REPLY_STATUSES = Set.of(Status.WAITING, Status.RESOLVED);

    private final TicketRepository tickets;
    private final UserRepository users;
    private final NotificationRepository notifications;
    private final AttachmentRepository attachments;
    private final ServiceRepository services;
    private final EmailRepository emails;

    TicketService(TicketRepository tickets, UserRepository users, NotificationRepository notifications,
            AttachmentRepository attachments, ServiceRepository services, EmailRepository emails) {
        this.tickets = tickets;
        this.users = users;
        this.notifications = notifications;
        this.attachments = attachments;
        this.services = services;
        this.emails = emails;
    }

    TicketPage list(Caller caller, TicketFilter filter, int page) {
        var total = tickets.count(caller, filter);
        return new TicketPage(tickets.findPage(caller, filter, PAGE_SIZE, (long) page * PAGE_SIZE),
                page, (int) Math.ceilDiv(total, PAGE_SIZE), total);
    }

    public TicketDetail get(Caller caller, long number) {
        return detail(caller, findVisible(caller, number));
    }

    RequesterDetail getRequester(UUID id) {
        var requester = findRequester(id);
        return new RequesterDetail(id, requester.name(), requester.entity(), tickets.findOpenOf(id));
    }

    @Transactional
    TicketDetail create(Caller caller, NewTicket ticket) {
        return create(caller, caller.id(), ticket);
    }

    /** The history says who typed it, and the requester is told. */
    @Transactional
    TicketDetail createFor(Caller caller, UUID requesterId, NewTicket ticket) {
        findRequester(requesterId);
        return create(caller, requesterId, ticket);
    }

    private Requester findRequester(UUID id) {
        return users.findRequester(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown requester, or without an entity"));
    }

    private TicketDetail create(Caller caller, UUID requesterId, NewTicket ticket) {
        if (ticket.serviceId() != null && !services.isActive(ticket.serviceId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown service");
        }
        rejectImpossibleDay(ticket.neededOn());
        tickets.keepCalendar();
        var opened = tickets.create(requesterId, ticket);
        if (opened.isEmpty()) {
            return get(caller, tickets.findOpened(requesterId, ticket.requestId()).orElseThrow(() ->
                    new ResponseStatusException(HttpStatus.FORBIDDEN, "Not attached to an entity yet")));
        }
        var number = opened.get();
        tickets.updateDueDate(number);
        tickets.addHistory(number, caller.id(), HistoryEntry.Type.CREATED, null, Status.NEW.name());
        notifications.add(Notification.Type.NEW_TICKET, number, caller.id());
        if (!requesterId.equals(caller.id())) {
            notifications.add(Notification.Type.OPENED_FOR_YOU, number, caller.id());
        }
        return get(caller, number);
    }

    @Transactional
    TicketDetail addMessage(Caller caller, long number, NewMessage message) {
        // Checked before the lookup: the answer must not depend on whether the ticket exists.
        if (message.internal() && !caller.isStaff()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Internal notes are for agents");
        }
        if (message.status() != null && !caller.isStaff()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only agents decide on the status along with a reply");
        }
        if (message.status() != null && (message.internal() || !REPLY_STATUSES.contains(message.status()))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only a reply can wait for the requester or resolve");
        }
        lockWithLinked(caller, number, message.status());
        var ticket = lockVisible(caller, number);
        // Before the other checks: the first one raised the version, and may have resolved the ticket.
        if (tickets.isWritten(number, caller.id(), message.requestId())) {
            return get(caller, number);
        }
        rejectIfOutdated(ticket, message.version());
        rejectIfClosed(ticket);
        if (message.status() != null && ticket.status() == Status.RESOLVED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The ticket is resolved");
        }
        tickets.addMessage(number, caller, message);
        if (message.internal()) {
            notifications.add(Notification.Type.INTERNAL_NOTE, number, caller.id());
            return get(caller, number);
        }
        if (caller.isStaff() && ticket.assignee() == null) {
            var name = users.find(caller.id()).orElseThrow().name();
            tickets.setAssignee(number, caller.id());
            tickets.addHistory(number, caller.id(), HistoryEntry.Type.ASSIGNEE, null, name);
        }
        var status = statusAfterReply(caller, ticket, message.status());
        var followers = new Long[0];
        if (status == ticket.status()) {
            tickets.touch(number);
        } else {
            followers = findFollowers(caller, number, status);
            changeStatus(caller, ticket, status, followers);
        }
        // One for both: the reply says more than the status that came with it.
        notifications.add(Notification.Type.REPLY, number, caller.id(), followers);
        return get(caller, number);
    }

    /** An agent who answers has begun: a new ticket that is theirs, or nobody's until now, is then in progress. */
    private static Status statusAfterReply(Caller caller, Ticket ticket, Status asked) {
        if (!caller.isStaff()) {
            return ticket.status() == Status.WAITING ? Status.IN_PROGRESS : ticket.status();
        }
        if (asked != null) {
            return asked;
        }
        var theirs = ticket.assignee() == null || ticket.assignee().id().equals(caller.id());
        return theirs && ticket.status() == Status.NEW ? Status.IN_PROGRESS : ticket.status();
    }

    @Transactional
    TicketDetail setStatus(Caller caller, long number, Status status, Integer expectedVersion) {
        lockWithLinked(caller, number, status);
        var ticket = lockVisible(caller, number);
        rejectIfOutdated(ticket, expectedVersion);
        if (!ticket.status().nextFor(caller.role()).contains(status)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "The ticket cannot go from %s to %s".formatted(ticket.status(), status));
        }
        var followers = findFollowers(caller, number, status);
        changeStatus(caller, ticket, status, followers);
        notifications.add(Notification.Type.STATUS, number, caller.id(), followers);
        return get(caller, number);
    }

    /** Links all of them to the main ticket or, with the reasons, none. */
    @Transactional
    TicketDetail link(Caller caller, long mainNumber, List<Long> numbers) {
        findVisible(caller, mainNumber);
        if (numbers.contains(mainNumber)) {
            throw refused(List.of(new Refusal(mainNumber, Refusal.Reason.SAME_TICKET)));
        }
        tickets.keepLinks(mainNumber);
        tickets.keepCalendar();
        var all = Stream.concat(Stream.of(mainNumber), numbers.stream()).distinct().toArray(Long[]::new);
        tickets.lock(all);
        var refusals = tickets.findRefusals(mainNumber, all);
        if (!refusals.isEmpty()) {
            throw refused(refusals);
        }
        tickets.link(mainNumber, caller.id(), numbers.toArray(Long[]::new));
        return get(caller, mainNumber);
    }

    @Transactional
    TicketDetail unlink(Caller caller, long number) {
        rejectIfClosed(lockVisible(caller, number));
        tickets.unlink(number, caller.id());
        return get(caller, number);
    }

    @Transactional
    TicketDetail setAssignee(Caller caller, long number, UUID assigneeId, Integer expectedVersion) {
        var ticket = lockVisible(caller, number);
        rejectIfOutdated(ticket, expectedVersion);
        rejectIfClosed(ticket);
        var current = ticket.assignee();
        if (!Objects.equals(assigneeId, current == null ? null : current.id())) {
            assign(caller, ticket, findAgent(assigneeId));
        }
        return get(caller, number);
    }

    /** Null for null: nobody. */
    private Person findAgent(UUID id) {
        return id == null ? null : users.findAgents().stream()
                .filter(agent -> agent.id().equals(id))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown agent"));
    }

    private void assign(Caller caller, Ticket ticket, Person assignee) {
        var number = ticket.number();
        var current = ticket.assignee();
        tickets.setAssignee(number, assignee == null ? null : assignee.id());
        tickets.addHistory(number, caller.id(), HistoryEntry.Type.ASSIGNEE,
                current == null ? null : current.name(), assignee == null ? null : assignee.name());
        notifications.add(Notification.Type.ASSIGNED, number, caller.id());
    }

    /** All open tickets of one agent go to another, or with null to nobody. */
    @Transactional
    void handOver(Caller caller, UUID fromId, UUID toId) {
        var assignee = findAgent(toId);
        if (fromId.equals(toId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The tickets are theirs already");
        }
        for (var number : tickets.lockOpenOf(fromId)) {
            assign(caller, findVisible(caller, number), assignee);
        }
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
            // Once it is resolved, the statistics compare that moment with the date that applied then.
            if (ticket.status() != Status.RESOLVED) {
                tickets.updateDueDate(number);
            }
            tickets.addHistory(number, caller.id(), HistoryEntry.Type.PRIORITY,
                    ticket.priority().name(), change.priority().name());
        }
        return get(caller, number);
    }

    /** Null takes the day away. Not once the ticket is resolved: that would change afterwards whether it was in time. */
    @Transactional
    TicketDetail setNeededOn(Caller caller, long number, LocalDate day, Integer expectedVersion) {
        var ticket = lockVisible(caller, number);
        rejectIfOutdated(ticket, expectedVersion);
        if (ticket.status() == Status.RESOLVED || ticket.status() == Status.CLOSED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The ticket is resolved");
        }
        // The same day stays possible when it has passed.
        if (!Objects.equals(day, ticket.neededOn())) {
            rejectImpossibleDay(day);
            tickets.setNeededOn(number, day);
            tickets.updateDueDate(number);
            tickets.addHistory(number, caller.id(), HistoryEntry.Type.NEEDED_ON,
                    Objects.toString(ticket.neededOn(), null), Objects.toString(day, null));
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

    /** The file is gone, but who deleted it stays in the history: for requesters only if they could see the file. */
    public void addDeletedFile(Caller caller, long number, String fileName, boolean internal) {
        tickets.addHistory(number, caller.id(),
                internal ? HistoryEntry.Type.INTERNAL_FILE_DELETED : HistoryEntry.Type.FILE_DELETED, fileName, null);
        if (!internal) {
            tickets.touch(number);
        }
    }

    private void changeStatus(Caller caller, Ticket ticket, Status status, Long... followers) {
        var numbers = Stream.concat(Stream.of(ticket.number()), Stream.of(followers)).toArray(Long[]::new);
        tickets.addWaitingTime(numbers).forEach(tickets::updateDueDate);
        if (ticket.status() == Status.RESOLVED && status == Status.IN_PROGRESS) {
            tickets.restartPeriod(ticket.number());
            tickets.updateDueDate(ticket.number());
            // The main ticket did not solve it.
            tickets.unlink(ticket.number(), caller.id());
        }
        tickets.setStatus(status, caller.id(), numbers);
        if (status == Status.WAITING || status == Status.RESOLVED) {
            emails.addAbout(status.name(), caller.id(), numbers);
        }
    }

    private static boolean isFollowed(Caller caller, Status status) {
        return caller.isStaff() && (status == Status.RESOLVED || status == Status.CLOSED);
    }

    /** Before lockVisible: linked tickets follow their main ticket into these statuses. */
    private void lockWithLinked(Caller caller, long number, Status status) {
        if (isFollowed(caller, status)) {
            findVisible(caller, number);
            tickets.keepLinks(number);
            var linked = tickets.findLinked(number).stream().map(LinkedTicket::number);
            tickets.keepCalendar();
            tickets.lock(Stream.concat(Stream.of(number), linked).toArray(Long[]::new));
        }
    }

    private Long[] findFollowers(Caller caller, long number, Status status) {
        return isFollowed(caller, status) ? tickets.findFollowers(number, status) : new Long[0];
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
        var staff = caller.isStaff();
        return new TicketDetail(ticket, tickets.findDescription(number), ticket.status().nextFor(caller.role()),
                tickets.findMessages(number, staff), tickets.findHistory(number, staff),
                attachments.findAll(number, staff), tickets.findRating(number).orElse(null),
                staff ? tickets.findMain(number).orElse(null) : null, staff ? tickets.findLinked(number) : List.of());
    }

    private void rejectImpossibleDay(LocalDate day) {
        if (day != null && !tickets.canBeNeededOn(day)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The day must be today or within a year from now");
        }
    }

    /** The expected version may be null: then the caller accepts whatever others changed. */
    private static void rejectIfOutdated(Ticket ticket, Integer expectedVersion) {
        if (expectedVersion != null && expectedVersion != ticket.version()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The ticket was changed by someone else");
        }
    }

    private static ErrorResponseException refused(List<Refusal> refusals) {
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "These tickets cannot be linked");
        problem.setProperty("refused", refusals);
        return new ErrorResponseException(HttpStatus.CONFLICT, problem, null);
    }

    private static void rejectIfClosed(Ticket ticket) {
        if (ticket.status() == Status.CLOSED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The ticket is closed");
        }
    }
}
