package io.github.khalidmhasni.ticketing.stats;

import java.util.UUID;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.github.khalidmhasni.ticketing.user.Role;
import io.github.khalidmhasni.ticketing.user.UserRepository;

@RestController
class StatsController {

    private final StatsService stats;
    private final UserRepository users;

    StatsController(StatsService stats, UserRepository users) {
        this.stats = stats;
        this.users = users;
    }

    @GetMapping("/api/stats")
    Stats get(@AuthenticationPrincipal Jwt token, @RequestParam(defaultValue = "30") @Min(7) @Max(365) int days) {
        if (Role.of(token).orElseThrow() != Role.REQUESTER) {
            return stats.ofAll(days);
        }
        var entity = users.find(UUID.fromString(token.getSubject())).orElseThrow().entity();
        return stats.ofEntity(entity == null ? null : entity.id(), days);
    }
}
