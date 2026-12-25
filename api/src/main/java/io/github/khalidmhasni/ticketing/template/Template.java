package io.github.khalidmhasni.ticketing.template;

import java.util.UUID;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** A ready-made reply. The id is ignored in requests, and so is the version of a new one. */
record Template(UUID id, @NotBlank @Size(max = 100) String title, @NotBlank @Size(max = 5000) String body,
        Integer version) {
}
