package io.github.khalidmhasni.ticketing.user;

import java.util.UUID;

import io.github.khalidmhasni.ticketing.entity.Entity;

/** The id is the Keycloak subject. Email and entity may be null, and the role of someone who may not use the app. */
public record User(UUID id, String name, String email, Role role, Entity entity) {
}
