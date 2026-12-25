package io.github.khalidmhasni.ticketing.followup;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

/**
 * After how many working days the requester is reminded of an answer that a ticket waits for, and a resolved ticket is
 * closed. Null is off, so a forgotten field must be an error and not a null.
 */
record FollowUp(
        @JsonProperty(required = true) @Min(1) @Max(30) Integer remindAfterDays,
        @JsonProperty(required = true) @Min(3) @Max(60) Integer closeAfterDays,
        Integer version) {
}
