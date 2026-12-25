package io.github.khalidmhasni.ticketing.article;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import io.github.khalidmhasni.ticketing.article.Proposal.Language;
import io.github.khalidmhasni.ticketing.ticket.Caller;
import io.github.khalidmhasni.ticketing.ticket.Status;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail;
import io.github.khalidmhasni.ticketing.ticket.TicketService;
import io.github.khalidmhasni.ticketing.user.UserRepository;

/** From an answer in a ticket to a help article. */
@RestController
@RequestMapping("/api")
class ProposalController {

    private final ProposalRepository proposals;
    private final TicketService tickets;
    private final UserRepository users;

    ProposalController(ProposalRepository proposals, TicketService tickets, UserRepository users) {
        this.proposals = proposals;
        this.tickets = tickets;
        this.users = users;
    }

    /** The subject and the public answers of the unit, the latest first, without what is personal. A question for missing points is no answer. */
    @GetMapping("/tickets/{number}/article-draft")
    Draft draft(@AuthenticationPrincipal Jwt token, @PathVariable long number) {
        var ticket = tickets.get(Caller.of(token, users), number);
        var personal = new PersonalDetails(ticket);
        return new Draft(personal.removedFrom(ticket.ticket().subject()), proposals.exists(number),
                ticket.messages().reversed().stream()
                        .filter(message -> message.fromStaff() && !message.internal() && message.points().isEmpty())
                        .map(message -> new Answer(message.id(), personal.removedFrom(message.body()), message.createdAt()))
                        .toList());
    }

    @PostMapping("/tickets/{number}/article-proposal")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void propose(@AuthenticationPrincipal Jwt token, @PathVariable long number, @Valid @RequestBody NewProposal proposal) {
        var caller = Caller.of(token, users);
        TicketDetail ticket = tickets.get(caller, number);
        var status = ticket.ticket().status();
        if (status != Status.RESOLVED && status != Status.CLOSED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The ticket is not resolved yet");
        }
        var personal = new PersonalDetails(ticket);
        if (personal.isIn(proposal.title()) || personal.isIn(proposal.body())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Has a name or a number of the person who asked");
        }
        if (!proposals.create(number, caller.id(), proposal)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An article was proposed from this ticket already");
        }
    }

    @GetMapping("/article-proposals")
    List<Proposal> list() {
        return proposals.findAll();
    }

    @DeleteMapping("/article-proposals/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void refuse(@PathVariable UUID id) {
        if (!proposals.delete(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown proposal");
        }
    }

    record Draft(String title, boolean proposed, List<Answer> answers) {
    }

    record Answer(long id, String text, OffsetDateTime at) {
    }

    record NewProposal(@NotNull Language language, @NotBlank @Size(max = 150) String title,
            @NotBlank @Size(max = 10000) String body) {
    }
}
