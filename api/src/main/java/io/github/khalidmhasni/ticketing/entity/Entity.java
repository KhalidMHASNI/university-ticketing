package io.github.khalidmhasni.ticketing.entity;

import java.util.UUID;

/** A part of the university that sends tickets: an institution or a central service. */
public record Entity(UUID id, String nameFr, String nameAr, String nameEn) {
}
