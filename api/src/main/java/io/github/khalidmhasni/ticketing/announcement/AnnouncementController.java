package io.github.khalidmhasni.ticketing.announcement;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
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

import io.github.khalidmhasni.ticketing.user.Role;

@RestController
@RequestMapping("/api/announcements")
class AnnouncementController {

    private final AnnouncementRepository announcements;

    AnnouncementController(AnnouncementRepository announcements) {
        this.announcements = announcements;
    }

    @GetMapping
    List<Announcement> list(@AuthenticationPrincipal Jwt token, @RequestParam(defaultValue = "false") boolean all) {
        return announcements.findAll(all && Role.of(token).orElseThrow() == Role.ADMIN);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Announcement create(@Valid @RequestBody Announcement announcement) {
        return announcements.create(announcement);
    }

    @PutMapping("/{id}")
    Announcement update(@PathVariable UUID id, @Valid @RequestBody Announcement announcement) {
        return announcements.update(id, announcement).orElseThrow(AnnouncementController::unknown);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID id) {
        if (!announcements.delete(id)) {
            throw unknown();
        }
    }

    private static ResponseStatusException unknown() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown announcement");
    }
}
