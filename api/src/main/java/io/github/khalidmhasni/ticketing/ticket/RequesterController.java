package io.github.khalidmhasni.ticketing.ticket;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import io.github.khalidmhasni.ticketing.entity.Entity;
import io.github.khalidmhasni.ticketing.ticket.TicketController.NewTicket;
import io.github.khalidmhasni.ticketing.user.Requester;
import io.github.khalidmhasni.ticketing.user.UserRepository;

/** For agents with somebody on the phone. Requesters get 403 for all of it, whoever they ask about. */
@RestController
@RequestMapping("/api/requesters")
class RequesterController {

    private final TicketService tickets;
    private final UserRepository users;

    RequesterController(TicketService tickets, UserRepository users) {
        this.tickets = tickets;
        this.users = users;
    }

    @GetMapping
    List<Requester> find(@RequestParam @NotBlank @Size(max = 100) String q) {
        return users.findRequesters(q);
    }

    @GetMapping("/{id}")
    RequesterDetail get(@PathVariable UUID id) {
        return tickets.getRequester(id);
    }

    @PostMapping("/{id}/tickets")
    @ResponseStatus(HttpStatus.CREATED)
    TicketDetail createTicket(@AuthenticationPrincipal Jwt token, @PathVariable UUID id,
            @Valid @RequestBody NewTicket ticket) {
        return tickets.createFor(Caller.of(token, users), id, ticket);
    }

    /** The latest first, so that a second call about one problem does not become a second ticket. */
    record RequesterDetail(UUID id, String name, Entity entity, List<Ticket> openTickets) {
    }
}
