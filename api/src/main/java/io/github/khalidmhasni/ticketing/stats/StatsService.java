package io.github.khalidmhasni.ticketing.stats;

import java.util.List;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.ToLongFunction;
import java.util.stream.Stream;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import io.github.khalidmhasni.ticketing.stats.Stats.Count;
import io.github.khalidmhasni.ticketing.stats.Stats.EntityCount;
import io.github.khalidmhasni.ticketing.stats.StatsRepository.Group;
import io.github.khalidmhasni.ticketing.ticket.Category;
import io.github.khalidmhasni.ticketing.ticket.Priority;
import io.github.khalidmhasni.ticketing.ticket.Status;

/** Repeatable read: all figures of one answer describe the same moment, also at midnight. */
@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
class StatsService {

    private final StatsRepository stats;

    StatsService(StatsRepository stats) {
        this.stats = stats;
    }

    Stats ofAll(int days) {
        return toStats(stats.findGroups(days), stats.findEntities(days), stats.findDays(days),
                stats.findAverageRating(days));
    }

    /** Null, for a user without an entity, matches no ticket. */
    Stats ofEntity(UUID entityId, int days) {
        return toStats(stats.findGroups(entityId, days), List.of(), stats.findDays(entityId, days),
                stats.findAverageRating(entityId, days));
    }

    private static Stats toStats(List<Group> groups, List<EntityCount> byEntity, List<Stats.Day> perDay,
            Double averageRating) {
        var open = groups.stream().filter(group -> isOpen(group.status())).toList();
        var resolved = sum(groups, Group::resolved);
        var hours = groups.stream().mapToDouble(Group::resolutionHours).sum();
        return new Stats(
                sum(open, Group::total),
                sum(open, Group::unassigned),
                sum(open, group -> group.status() == Status.WAITING ? group.total() : 0),
                sum(open, Group::overdue),
                sum(groups, Group::created),
                resolved,
                resolved == 0 ? null : hours / resolved,
                resolved == 0 ? null : 100.0 * sum(groups, Group::resolvedInTime) / resolved,
                averageRating,
                count(Status.values(), groups, Group::status, Group::total),
                count(Priority.values(), open, Group::priority, Group::total),
                count(Category.values(), groups, Group::category, Group::created),
                byEntity,
                perDay);
    }

    private static boolean isOpen(Status status) {
        return status != Status.RESOLVED && status != Status.CLOSED;
    }

    private static <E extends Enum<E>> List<Count> count(E[] keys, List<Group> groups, Function<Group, E> key,
            ToLongFunction<Group> figure) {
        return Stream.of(keys)
                .map(value -> new Count(value.name(),
                        sum(groups.stream().filter(group -> key.apply(group) == value).toList(), figure)))
                .toList();
    }

    private static long sum(List<Group> groups, ToLongFunction<Group> figure) {
        return groups.stream().mapToLong(figure).sum();
    }
}
