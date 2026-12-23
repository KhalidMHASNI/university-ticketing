package io.github.khalidmhasni.ticketing.stats;

import java.time.LocalDate;
import java.util.List;

import io.github.khalidmhasni.ticketing.entity.Entity;

/** The averages and the percentage are null when there is nothing to calculate them from. */
record Stats(long open, long unassigned, long waiting, long overdue, long created, long resolved,
        Double averageResolutionHours, Double resolvedInTimePercent, Double averageRating,
        List<Count> byStatus, List<Count> byPriority, List<Count> byCategory, List<EntityCount> byEntity,
        List<Day> perDay) {

    record Count(String key, long count) {
    }

    record EntityCount(Entity entity, long count) {
    }

    record Day(LocalDate date, long created, long resolved) {
    }
}
