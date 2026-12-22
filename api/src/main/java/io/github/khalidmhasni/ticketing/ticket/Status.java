package io.github.khalidmhasni.ticketing.ticket;

import java.util.List;

import io.github.khalidmhasni.ticketing.user.Role;

public enum Status {
    NEW, IN_PROGRESS, WAITING, RESOLVED, CLOSED;

    /** The only definition of the moves a user may ask for. */
    List<Status> nextFor(Role role) {
        if (role == Role.REQUESTER) {
            return this == RESOLVED ? List.of(IN_PROGRESS) : List.of();
        }
        return switch (this) {
            case NEW, WAITING -> List.of(IN_PROGRESS);
            case IN_PROGRESS -> List.of(WAITING, RESOLVED);
            case RESOLVED -> List.of(CLOSED, IN_PROGRESS);
            case CLOSED -> List.of();
        };
    }
}
