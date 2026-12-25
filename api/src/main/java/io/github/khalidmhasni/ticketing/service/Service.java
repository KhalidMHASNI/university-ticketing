package io.github.khalidmhasni.ticketing.service;

import java.util.UUID;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import io.github.khalidmhasni.ticketing.ticket.Category;
import io.github.khalidmhasni.ticketing.ticket.Priority;

/**
 * Something the pôle de digitalisation can be asked for. The hint says what to write in the ticket; category and
 * priority are only suggested. The id is ignored in requests, and so is the version of a new one.
 */
record Service(
        UUID id,
        @NotBlank @Size(max = 100) String nameFr,
        @NotBlank @Size(max = 100) String nameAr,
        @NotBlank @Size(max = 100) String nameEn,
        @NotBlank @Size(max = 300) String descriptionFr,
        @NotBlank @Size(max = 300) String descriptionAr,
        @NotBlank @Size(max = 300) String descriptionEn,
        @NotBlank @Size(max = 1000) String hintFr,
        @NotBlank @Size(max = 1000) String hintAr,
        @NotBlank @Size(max = 1000) String hintEn,
        @NotNull Category category,
        @NotNull Priority priority,
        @NotNull ServiceSummary.Icon icon,
        @NotNull @Min(0) @Max(1000) Integer position,
        @NotNull Boolean active,
        Integer version) {
}
