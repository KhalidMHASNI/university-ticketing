package io.github.khalidmhasni.ticketing.announcement;

import java.time.OffsetDateTime;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * A message shown to everybody for a while; the database checks that it ends after it starts.
 * The id is ignored in requests, and so is the version of a new one. A null end means no end, so a forgotten field must be an error and not a null.
 */
record Announcement(
        UUID id,
        @NotNull Level level,
        @NotBlank @Size(max = 500) String textFr,
        @NotBlank @Size(max = 500) String textAr,
        @NotBlank @Size(max = 500) String textEn,
        @NotNull OffsetDateTime startsAt,
        @JsonProperty(required = true) OffsetDateTime endsAt,
        Integer version) {

    enum Level {
        INFO, WARNING, OUTAGE
    }
}
