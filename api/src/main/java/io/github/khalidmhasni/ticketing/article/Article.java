package io.github.khalidmhasni.ticketing.article;

import java.util.UUID;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import io.github.khalidmhasni.ticketing.ticket.Category;

/** A help article; a draft until it is published. The id is ignored in requests, and so is the version of a new one. */
record Article(
        UUID id,
        @NotNull Category category,
        @NotBlank @Size(max = 150) String titleFr,
        @NotBlank @Size(max = 150) String titleAr,
        @NotBlank @Size(max = 150) String titleEn,
        @NotBlank @Size(max = 10000) String bodyFr,
        @NotBlank @Size(max = 10000) String bodyAr,
        @NotBlank @Size(max = 10000) String bodyEn,
        @NotNull Boolean published,
        Integer version) {
}
