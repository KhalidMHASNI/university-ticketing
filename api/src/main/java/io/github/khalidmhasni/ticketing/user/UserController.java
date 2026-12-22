package io.github.khalidmhasni.ticketing.user;

import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonProperty;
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

@RestController
@RequestMapping("/api")
class UserController {

    private final UserRepository users;

    UserController(UserRepository users) {
        this.users = users;
    }

    @GetMapping("/me")
    User me(@AuthenticationPrincipal Jwt token) {
        return get(UUID.fromString(token.getSubject()));
    }

    @GetMapping("/users")
    List<User> list() {
        return users.findAll();
    }

    @GetMapping("/agents")
    List<Person> listAgents() {
        return users.findAgents();
    }

    @PutMapping("/users/{id}/entity")
    User setEntity(@PathVariable UUID id, @RequestBody Attachment attachment) {
        users.setEntity(id, attachment.entityId());
        return get(id);
    }

    private User get(UUID id) {
        return users.find(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown user"));
    }

    /** Null detaches the user, so a forgotten field must be an error and not a null. */
    record Attachment(@JsonProperty(required = true) UUID entityId) {
    }
}
