package io.github.khalidmhasni.ticketing.settings;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** Hours allowed to resolve a ticket of each priority. */
record Sla(
        @JsonProperty("URGENT") @NotNull @Min(1) @Max(8760) Integer urgent,
        @JsonProperty("HIGH") @NotNull @Min(1) @Max(8760) Integer high,
        @JsonProperty("NORMAL") @NotNull @Min(1) @Max(8760) Integer normal,
        @JsonProperty("LOW") @NotNull @Min(1) @Max(8760) Integer low) {
}
