package io.github.khalidmhasni.ticketing.user;

import com.fasterxml.jackson.annotation.JsonUnwrapped;

/** What administrators see of a user. Without a role nobody can work with the app, whatever tickets they still have. */
record ManagedUser(@JsonUnwrapped User user, boolean active, int openTickets) {
}
