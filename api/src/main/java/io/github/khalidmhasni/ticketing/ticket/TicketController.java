package io.github.khalidmhasni.ticketing.ticket;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

import io.github.khalidmhasni.ticketing.audit.AuditLog;
import io.github.khalidmhasni.ticketing.user.UserRepository;

@RestController
@RequestMapping("/api/tickets")
class TicketController {

    private final TicketService tickets;
    private final TicketExport export;
    private final UserRepository users;
    private final AuditLog audit;

    TicketController(TicketService tickets, TicketExport export, UserRepository users, AuditLog audit) {
        this.tickets = tickets;
        this.export = export;
        this.users = users;
        this.audit = audit;
    }

    @GetMapping
    TicketPage list(@AuthenticationPrincipal Jwt token, @Valid @ModelAttribute TicketFilter filter,
            @RequestParam(defaultValue = "0") @Min(0) int page) {
        return tickets.list(caller(token), filter, page);
    }

    @GetMapping("/export")
    void export(@AuthenticationPrincipal Jwt token, @Valid @ModelAttribute TicketFilter filter,
            HttpServletRequest request, HttpServletResponse response) {
        var caller = caller(token);
        // A file with everybody's tickets leaves the app. What was searched for may name a person and stays out.
        audit.add(caller.id(), "GET", UriComponentsBuilder.fromPath(request.getRequestURI())
                .query(request.getQueryString()).replaceQueryParam("q").build().toUriString());
        export.write(caller, filter, response);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    TicketDetail create(@AuthenticationPrincipal Jwt token, @Valid @RequestBody NewTicket ticket) {
        return tickets.create(caller(token), ticket);
    }

    @GetMapping("/{number}")
    TicketDetail get(@AuthenticationPrincipal Jwt token, @PathVariable long number) {
        var caller = caller(token);
        var ticket = tickets.get(caller, number);
        audit.addRead(caller.id(), "/api/tickets/" + number, number);
        return ticket;
    }

    @PostMapping("/{number}/messages")
    TicketDetail addMessage(@AuthenticationPrincipal Jwt token, @PathVariable long number,
            @Valid @RequestBody NewMessage message) {
        return tickets.addMessage(caller(token), number, message);
    }

    @PutMapping("/{number}/status")
    TicketDetail setStatus(@AuthenticationPrincipal Jwt token, @PathVariable long number,
            @Valid @RequestBody StatusChange change) {
        return tickets.setStatus(caller(token), number, change.status(), change.version());
    }

    @PutMapping("/{number}/assignee")
    TicketDetail setAssignee(@AuthenticationPrincipal Jwt token, @PathVariable long number,
            @RequestBody Assignment assignment) {
        return tickets.setAssignee(caller(token), number, assignment.assigneeId(), assignment.version());
    }

    @PutMapping("/{number}/classification")
    TicketDetail setClassification(@AuthenticationPrincipal Jwt token, @PathVariable long number,
            @Valid @RequestBody Classification classification) {
        return tickets.setClassification(caller(token), number, classification);
    }

    @PutMapping("/{number}/needed-on")
    TicketDetail setNeededOn(@AuthenticationPrincipal Jwt token, @PathVariable long number,
            @RequestBody NeededDay day) {
        return tickets.setNeededOn(caller(token), number, day.neededOn(), day.version());
    }

    @PutMapping("/{number}/rating")
    TicketDetail rate(@AuthenticationPrincipal Jwt token, @PathVariable long number,
            @Valid @RequestBody NewRating rating) {
        return tickets.rate(caller(token), number, rating);
    }

    @PostMapping("/{number}/linked")
    TicketDetail link(@AuthenticationPrincipal Jwt token, @PathVariable long number,
            @Valid @RequestBody Links links) {
        return tickets.link(caller(token), number, links.numbers());
    }

    @DeleteMapping("/{number}/main")
    TicketDetail unlink(@AuthenticationPrincipal Jwt token, @PathVariable long number) {
        return tickets.unlink(caller(token), number);
    }

    private Caller caller(Jwt token) {
        return Caller.of(token, users);
    }

    /** The request, the service and the day may be null. */
    record NewTicket(
            UUID requestId,
            UUID serviceId,
            @NotNull Category category,
            @NotNull Priority priority,
            @NotBlank @Size(max = 150) String subject,
            @NotBlank @Size(max = 5000) String description,
            LocalDate neededOn) {
    }

    /** The request, the status and the version may be null. The points are known by their French text. */
    record NewMessage(UUID requestId, @NotNull @Size(max = 5000) String body, Boolean internal, Status status,
            Integer version, @Size(max = 50) List<@NotNull String> points) {

        NewMessage {
            points = points == null ? List.of() : points;
            internal = internal != null && internal;
        }
    }

    record StatusChange(@NotNull Status status, Integer version) {
    }

    /** The version may be null. */
    record Classification(@NotNull Category category, @NotNull Priority priority, Integer version) {
    }

    record NewRating(@NotNull @Min(1) @Max(5) Integer score, @Size(max = 1000) String comment) {
    }

    record Links(@NotEmpty @Size(max = 100) List<@NotNull Long> numbers) {
    }

    /** Null takes the day away, so a forgotten field must be an error and not a null. */
    record NeededDay(@JsonProperty(required = true) LocalDate neededOn, Integer version) {
    }

    /** Null unassigns, so a forgotten field must be an error and not a null. */
    record Assignment(@JsonProperty(required = true) UUID assigneeId, Integer version) {
    }
}
