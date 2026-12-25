package io.github.khalidmhasni.ticketing.announcement;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import io.github.khalidmhasni.ticketing.announcement.Announcement.ForCaller;
import io.github.khalidmhasni.ticketing.ticket.Caller;
import io.github.khalidmhasni.ticketing.ticket.TicketDetail;
import io.github.khalidmhasni.ticketing.ticket.TicketService;
import io.github.khalidmhasni.ticketing.user.Role;
import io.github.khalidmhasni.ticketing.user.UserRepository;

@RestController
@RequestMapping("/api/announcements")
class AnnouncementController {

    private final AnnouncementRepository announcements;
    private final TicketService tickets;
    private final UserRepository users;

    AnnouncementController(AnnouncementRepository announcements, TicketService tickets, UserRepository users) {
        this.announcements = announcements;
        this.tickets = tickets;
        this.users = users;
    }

    @GetMapping
    List<ForCaller> list(@AuthenticationPrincipal Jwt token, @RequestParam(defaultValue = "false") boolean all) {
        var caller = Caller.of(token, users);
        return announcements.findAll(caller, all && caller.role() == Role.ADMIN);
    }

    /** "I have the same problem": the ticket that the caller already has about it, or a new one. */
    @PostMapping("/{id}/tickets")
    TicketDetail report(@AuthenticationPrincipal Jwt token, @PathVariable UUID id, @Valid @RequestBody Report report) {
        var announcement = announcements.findShown(id).orElseThrow(AnnouncementController::unknown);
        if (announcement.mainNumber() == null) {
            throw unknown();
        }
        var text = switch (report.language()) {
            case FR -> announcement.textFr();
            case AR -> announcement.textAr();
            case EN -> announcement.textEn();
        };
        return tickets.report(Caller.of(token, users), id, announcement.mainNumber(), text);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Announcement create(@Valid @RequestBody Announcement announcement) {
        rejectOtherThanMain(null, announcement);
        return announcements.create(announcement);
    }

    @PutMapping("/{id}")
    Announcement update(@PathVariable UUID id, @Valid @RequestBody Announcement announcement) {
        rejectOtherThanMain(id, announcement);
        return announcements.update(id, announcement).orElseThrow(AnnouncementController::unknown);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID id) {
        if (!announcements.delete(id)) {
            throw unknown();
        }
    }

    private void rejectOtherThanMain(UUID id, Announcement announcement) {
        if (announcement.mainNumber() != null && !announcements.canBeAbout(id, announcement.mainNumber())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The main ticket must be open and not linked to another");
        }
    }

    /** The language that the ticket is written in. */
    record Report(@NotNull Language language) {

        enum Language {
            FR, AR, EN
        }
    }

    private static ResponseStatusException unknown() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown announcement");
    }
}
