package io.github.khalidmhasni.ticketing.ticket;

import java.util.UUID;

import org.springframework.security.oauth2.jwt.Jwt;

import io.github.khalidmhasni.ticketing.user.Role;
import io.github.khalidmhasni.ticketing.user.UserRepository;

/** Who is asking: the role from their token, and the entity they are attached to now, or null. */
public record Caller(UUID id, Role role, UUID entityId) {

    public static Caller of(Jwt token, UserRepository users) {
        var profile = users.find(UUID.fromString(token.getSubject())).orElseThrow();
        var entity = profile.entity();
        return new Caller(profile.id(), Role.of(token).orElseThrow(), entity == null ? null : entity.id());
    }

    public boolean isStaff() {
        return role != Role.REQUESTER;
    }

    /** The entity keeps its tickets when someone leaves it. Whoever opened one still has to answer the questions about it. */
    boolean canSee(Ticket ticket) {
        return isStaff() || ticket.entity().id().equals(entityId) || ticket.requester().id().equals(id);
    }
}
