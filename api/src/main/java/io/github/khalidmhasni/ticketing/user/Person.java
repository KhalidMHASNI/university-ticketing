package io.github.khalidmhasni.ticketing.user;

import java.util.UUID;

/** What other users may see of a user. */
public record Person(UUID id, String name) {
}
