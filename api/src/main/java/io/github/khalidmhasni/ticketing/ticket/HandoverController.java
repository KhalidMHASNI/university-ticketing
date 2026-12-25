package io.github.khalidmhasni.ticketing.ticket;

import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import io.github.khalidmhasni.ticketing.user.UserRepository;

/** For administrators: the open tickets of an agent who leaves go to another one. */
@RestController
class HandoverController {

    private final TicketService tickets;
    private final UserRepository users;

    HandoverController(TicketService tickets, UserRepository users) {
        this.tickets = tickets;
        this.users = users;
    }

    @PutMapping("/api/users/{id}/open-tickets")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void handOver(@AuthenticationPrincipal Jwt token, @PathVariable UUID id, @RequestBody Handover handover) {
        tickets.handOver(Caller.of(token, users), id, handover.assigneeId());
    }

    /** Null leaves the tickets to whoever takes them, so a forgotten field must be an error and not a null. */
    record Handover(@JsonProperty(required = true) UUID assigneeId) {
    }
}
