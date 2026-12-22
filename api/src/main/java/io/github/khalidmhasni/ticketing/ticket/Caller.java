package io.github.khalidmhasni.ticketing.ticket;

import java.util.UUID;

import io.github.khalidmhasni.ticketing.user.Role;

/** Who is asking: the role from their token, and the entity they are attached to now, or null. */
record Caller(UUID id, Role role, UUID entityId) {

    boolean isStaff() {
        return role != Role.REQUESTER;
    }

    boolean canSee(Ticket ticket) {
        return isStaff() || ticket.entity().id().equals(entityId);
    }
}
