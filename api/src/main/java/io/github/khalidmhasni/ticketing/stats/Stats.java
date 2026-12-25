package io.github.khalidmhasni.ticketing.stats;

import java.time.LocalDate;
import java.util.List;

import io.github.khalidmhasni.ticketing.entity.Entity;
import io.github.khalidmhasni.ticketing.service.ServiceSummary;

/**
 * The averages and the percentages are null when there is nothing to calculate them from. "Previous" is the month before
 * a month, or as many days before the last ones.
 */
record Stats(long open, long unassigned, long waiting, long overdue, long created, long resolved,
        Double averageResolutionHours, Double resolvedInTimePercent, Double averageRating, Previous previous,
        List<Count> byStatus, List<Count> byPriority, List<PeriodCount> byCategory, List<ServiceCount> byService,
        List<EntityCount> byEntity, List<Day> perDay) {

    record Previous(LocalDate from, LocalDate to, long created, long resolved, Double averageResolutionHours,
            Double resolvedInTimePercent, Double averageRating) {
    }

    record Count(String key, long count) {
    }

    record PeriodCount(String key, long count, long previous) {
    }

    /** The service is null for the tickets opened without one. */
    record ServiceCount(ServiceSummary service, long created, long previousCreated, long resolved,
            Double resolvedInTimePercent) {
    }

    record EntityCount(Entity entity, long count, long previous) {
    }

    record Day(LocalDate date, long created, long resolved) {
    }
}
