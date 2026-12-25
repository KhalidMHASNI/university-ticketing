package io.github.khalidmhasni.ticketing.user;

import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import io.github.khalidmhasni.ticketing.email.EmailRepository;

@RestController
@RequestMapping("/api")
class UserController {

    private final UserRepository users;
    private final EmailRepository emails;

    UserController(UserRepository users, EmailRepository emails) {
        this.users = users;
        this.emails = emails;
    }

    @GetMapping("/me")
    User me(@AuthenticationPrincipal Jwt token) {
        return users.find(UUID.fromString(token.getSubject())).orElseThrow();
    }

    @GetMapping("/users")
    List<ManagedUser> list() {
        return users.findAll();
    }

    @GetMapping("/agents")
    List<Person> listAgents() {
        return users.findAgents();
    }

    @PutMapping("/users/{id}/entity")
    ManagedUser setEntity(@PathVariable UUID id, @RequestBody Attachment attachment) {
        if (attachment.entityId() != null) {
            emails.addAttached(id);
        }
        users.setEntity(id, attachment.entityId());
        return get(id);
    }

    @PutMapping("/users/{id}/active")
    ManagedUser setActive(@AuthenticationPrincipal Jwt token, @PathVariable UUID id, @Valid @RequestBody Access access) {
        if (id.equals(UUID.fromString(token.getSubject()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Nobody can close their own access");
        }
        users.setActive(id, access.active());
        return get(id);
    }

    private ManagedUser get(UUID id) {
        return users.findManaged(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown user"));
    }

    record Access(@NotNull Boolean active) {
    }

    /** Null detaches the user, so a forgotten field must be an error and not a null. */
    record Attachment(@JsonProperty(required = true) UUID entityId) {
    }
}
