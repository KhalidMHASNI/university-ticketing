package io.github.khalidmhasni.ticketing.notification;

import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import io.github.khalidmhasni.ticketing.user.Role;

@RestController
@RequestMapping("/api/notifications")
class NotificationController {

    private final NotificationRepository notifications;

    NotificationController(NotificationRepository notifications) {
        this.notifications = notifications;
    }

    @GetMapping
    List<Notification> list(@AuthenticationPrincipal Jwt token) {
        return notifications.findLatest(id(token), isStaff(token));
    }

    @GetMapping("/unread-count")
    UnreadCount countUnread(@AuthenticationPrincipal Jwt token) {
        return new UnreadCount(notifications.countUnread(id(token), isStaff(token)));
    }

    @PostMapping("/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void markRead(@AuthenticationPrincipal Jwt token, @Valid @RequestBody ReadRequest request) {
        notifications.markRead(id(token), isStaff(token), request.ids());
    }

    private static UUID id(Jwt token) {
        return UUID.fromString(token.getSubject());
    }

    private static boolean isStaff(Jwt token) {
        return Role.of(token).orElseThrow() != Role.REQUESTER;
    }

    record UnreadCount(int count) {
    }

    /** Null means all of them, so a forgotten field must be an error and not a null. */
    record ReadRequest(@JsonProperty(required = true) @Size(max = 50) List<@NotNull Long> ids) {
    }
}
