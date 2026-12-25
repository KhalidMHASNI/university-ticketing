package io.github.khalidmhasni.ticketing.stats;

import java.time.LocalDate;
import java.util.UUID;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.github.khalidmhasni.ticketing.stats.StatsRepository.Period;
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

    /** Of a calendar month, or without one of the last days. */
    @GetMapping("/api/stats")
    Stats get(@AuthenticationPrincipal Jwt token, @RequestParam(defaultValue = "30") @Min(7) @Max(365) int days,
            @RequestParam(required = false) @Pattern(regexp = "20\\d\\d-(0[1-9]|1[0-2])") String month) {
        var period = new Period(days, month == null ? null : LocalDate.parse(month + "-01"));
        if (Role.of(token).orElseThrow() != Role.REQUESTER) {
            return stats.ofAll(period);
        }
        var entity = users.find(UUID.fromString(token.getSubject())).orElseThrow().entity();
        return stats.ofEntity(entity == null ? null : entity.id(), period);
    }
}
