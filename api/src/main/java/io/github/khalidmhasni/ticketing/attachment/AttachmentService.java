package io.github.khalidmhasni.ticketing.attachment;

import java.io.InputStream;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import io.github.khalidmhasni.ticketing.ticket.Caller;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail;
import io.github.khalidmhasni.ticketing.ticket.TicketService;
import io.github.khalidmhasni.ticketing.user.Role;

@Service
class AttachmentService {

    private static final int MAX_PER_TICKET = 20;

    private final AttachmentRepository attachments;
    private final TicketService tickets;

    AttachmentService(AttachmentRepository attachments, TicketService tickets) {
        this.attachments = attachments;
        this.tickets = tickets;
    }

    @Transactional
    TicketDetail add(Caller caller, long number, String fileName, FileType type, boolean internal,
            InputStream content, long size) {
        tickets.lockOpen(caller, number);
        // Public and internal files are counted apart: a shared limit would tell requesters about internal files.
        if (attachments.count(number, internal) >= MAX_PER_TICKET) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "The ticket already has %d files".formatted(MAX_PER_TICKET));
        }
        attachments.add(number, caller.id(), fileName, type, internal, content, size);
        if (!internal) {
            tickets.touch(number);
        }
        return tickets.get(caller, number);
    }

    Attachment get(Caller caller, long number, UUID id) {
        tickets.findVisible(caller, number);
        return attachments.find(number, id, caller.isStaff())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown file"));
    }

    @Transactional
    void delete(Caller caller, long number, UUID id) {
        tickets.lockOpen(caller, number);
        var attachment = get(caller, number, id);
        if (caller.role() != Role.ADMIN && !attachment.author().id().equals(caller.id())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only its author or an administrator may delete a file");
        }
        attachments.delete(id);
        tickets.addDeletedFile(caller, number, attachment.fileName(), attachment.internal());
    }
}
