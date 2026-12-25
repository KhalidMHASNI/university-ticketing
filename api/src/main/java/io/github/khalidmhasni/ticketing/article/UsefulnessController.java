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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** What helps in the help centre, and what is missing there. */
@RestController
@RequestMapping("/api")
class UsefulnessController {

    private final UsefulnessRepository usefulness;

    UsefulnessController(UsefulnessRepository usefulness) {
        this.usefulness = usefulness;
    }

    /** One opinion per person and article; a new one replaces the old one. */
    @PutMapping("/articles/{id}/feedback")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void judge(@AuthenticationPrincipal Jwt token, @PathVariable UUID id, @Valid @RequestBody Opinion opinion) {
        if (!usefulness.judge(id, UUID.fromString(token.getSubject()), opinion.helpful())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown article");
        }
    }

    @GetMapping("/article-feedback")
    List<Feedback> feedback() {
        return usefulness.findFeedback();
    }

    @PostMapping("/missed-searches")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void missed(@Valid @RequestBody Search search) {
        // Numbers and addresses are the most personal part of what people type, and no title has them
        var words = search.words().replaceAll("\\S+@\\S+|\\S*\\p{Nd}{5,}\\S*", " ").replaceAll("(?U)\\s+", " ").strip();
        if (words.length() > 2) {
            usefulness.addMissed(words);
        }
    }

    @GetMapping("/missed-searches")
    List<MissedSearch> missedSearches() {
        return usefulness.findMissed();
    }

    @DeleteMapping("/missed-searches/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void settle(@PathVariable UUID id) {
        if (!usefulness.deleteMissed(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown search");
        }
    }

    record Opinion(@NotNull Boolean helpful) {
    }

    record Search(@NotBlank @Size(max = 100) String words) {
    }

    record Feedback(UUID articleId, long helpful, long notHelpful) {
    }

    record MissedSearch(UUID id, String words, int times, OffsetDateTime lastAt) {
    }
}
