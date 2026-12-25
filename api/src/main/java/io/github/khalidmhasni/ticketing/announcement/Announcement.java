package io.github.khalidmhasni.ticketing.announcement;

import java.time.OffsetDateTime;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * A message shown to everybody for a while; the database checks that it ends after it starts.
 * The id is ignored in requests, and so is the version of a new one. A null end means no end, so a forgotten field must
 * be an error and not a null. The main ticket may be null. Requesters never see its number, only {@link ForCaller}.
 */
record Announcement(
        UUID id,
        @NotNull Level level,
        @NotBlank @Size(max = 500) String textFr,
        @NotBlank @Size(max = 500) String textAr,
        @NotBlank @Size(max = 500) String textEn,
        @NotNull OffsetDateTime startsAt,
        @JsonProperty(required = true) OffsetDateTime endsAt,
        Long mainNumber,
        Integer version) {

    enum Level {
        INFO, WARNING, OUTAGE
    }

    /**
     * With whether the caller may say that they have the same problem, and the number of the ticket they have about it
     * already, or null.
     */
    record ForCaller(@JsonUnwrapped Announcement announcement, boolean canReport, Long ticketNumber) {
    }
}
