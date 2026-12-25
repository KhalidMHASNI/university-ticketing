package io.github.khalidmhasni.ticketing.article;

import java.time.OffsetDateTime;
import java.util.UUID;

import io.github.khalidmhasni.ticketing.ticket.Category;
import io.github.khalidmhasni.ticketing.user.Person;

/** An article that an agent proposes, in one language. The category is that of the ticket. */
record Proposal(UUID id, long ticketNumber, Category category, Language language, String title, String body,
        Person proposedBy, OffsetDateTime at) {

    /** As in the addresses of the web app. */
    enum Language {
        fr, ar, en
    }
}
