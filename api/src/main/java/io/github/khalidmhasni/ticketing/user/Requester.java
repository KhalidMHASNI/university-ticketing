package io.github.khalidmhasni.ticketing.user;

import java.util.UUID;

import io.github.khalidmhasni.ticketing.entity.Entity;

/** What agents see of someone for whom they may open a ticket: never the email address. */
public record Requester(UUID id, String name, Entity entity) {
}
