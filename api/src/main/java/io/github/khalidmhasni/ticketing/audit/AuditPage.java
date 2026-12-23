package io.github.khalidmhasni.ticketing.audit;

import java.time.OffsetDateTime;
import java.util.List;

import io.github.khalidmhasni.ticketing.user.Person;

record AuditPage(List<Entry> items, int page, int totalPages, long totalItems) {

    record Entry(long id, Person actor, String method, String path, OffsetDateTime at) {
    }
}
