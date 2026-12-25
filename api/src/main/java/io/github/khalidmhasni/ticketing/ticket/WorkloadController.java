package io.github.khalidmhasni.ticketing.ticket;

import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.github.khalidmhasni.ticketing.user.Person;
import io.github.khalidmhasni.ticketing.user.UserRepository;

/** Who has how many tickets, and handing them over when somebody is away or leaves. */
@RestController
@RequestMapping("/api/workload")
class WorkloadController {

    private final TicketService tickets;
    private final TicketRepository repository;
    private final UserRepository users;

    WorkloadController(TicketService tickets, TicketRepository repository, UserRepository users) {
        this.tickets = tickets;
        this.repository = repository;
        this.users = users;
    }

    @GetMapping
    List<Load> list() {
        return repository.findWorkload();
    }

    /** What the person, or nobody, has to deal with: the first to be due first. */
    @GetMapping("/tickets")
    List<Ticket> tickets(@RequestParam(required = false) UUID assignee) {
        return repository.findUnresolved(assignee, Move.MOST);
    }

    @PostMapping("/moves")
    Moved move(@AuthenticationPrincipal Jwt token, @Valid @RequestBody Move move) {
        return new Moved(tickets.move(Caller.of(token, users), move));
    }

    /** The person is null for the tickets that nobody has. Late ones are among the open ones. */
    record Load(Person person, boolean agent, int open, int waiting, int late) {
    }

    /** Null stands for nobody, so a forgotten field must be an error. */
    record Move(@JsonProperty(required = true) UUID from, @JsonProperty(required = true) UUID to,
            @NotEmpty @Size(max = MOST) List<@NotNull Long> numbers) {

        static final int MOST = 100;
    }

    record Moved(int count) {
    }
}
