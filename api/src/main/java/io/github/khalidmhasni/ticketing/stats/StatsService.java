package io.github.khalidmhasni.ticketing.stats;

import java.util.List;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.ToLongFunction;
import java.util.stream.Stream;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import io.github.khalidmhasni.ticketing.stats.Stats.Count;
import io.github.khalidmhasni.ticketing.stats.Stats.PeriodCount;
import io.github.khalidmhasni.ticketing.stats.Stats.Previous;
import io.github.khalidmhasni.ticketing.stats.StatsRepository.Group;
import io.github.khalidmhasni.ticketing.stats.StatsRepository.Period;
import io.github.khalidmhasni.ticketing.stats.StatsRepository.Scope;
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

    Stats ofAll(Period period) {
        return of(new Scope(true, null), period);
    }

    /** Null, for a user without an entity, matches no ticket. Which entities open the most is not a requester's business. */
    Stats ofEntity(UUID entityId, Period period) {
        return of(new Scope(false, entityId), period);
    }

    private Stats of(Scope scope, Period period) {
        var perDay = stats.findDays(scope, period);
        if (perDay.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The month has not begun");
        }
        var groups = stats.findGroups(scope, period);
        var open = groups.stream().filter(group -> isOpen(group.status())).toList();
        var results = stats.findResults(scope, period);
        var ratings = stats.findRatings(scope, period);
        return new Stats(
                sum(open, Group::total),
                sum(open, Group::unassigned),
                sum(open, group -> group.status() == Status.WAITING ? group.total() : 0),
                sum(open, Group::overdue),
                sum(groups, Group::created),
                results.resolved(),
                results.hours(),
                results.inTime(),
                ratings.average(),
                new Previous(results.previous(), results.previousLast(), sum(groups, Group::createdBefore),
                        results.resolvedBefore(), results.hoursBefore(), results.inTimeBefore(), ratings.averageBefore()),
                count(Status.values(), groups, Group::status),
                count(Priority.values(), open, Group::priority),
                Stream.of(Category.values()).map(category -> {
                    var ofCategory = groups.stream().filter(group -> group.category() == category).toList();
                    return new PeriodCount(category.name(), sum(ofCategory, Group::created),
                            sum(ofCategory, Group::createdBefore));
                }).toList(),
                stats.findServices(scope, period),
                scope.all() ? stats.findEntities(scope, period) : List.of(),
                perDay);
    }

    private static boolean isOpen(Status status) {
        return status != Status.RESOLVED && status != Status.CLOSED;
    }

    private static <E extends Enum<E>> List<Count> count(E[] keys, List<Group> groups, Function<Group, E> key) {
        return Stream.of(keys)
                .map(value -> new Count(value.name(),
                        sum(groups.stream().filter(group -> key.apply(group) == value).toList(), Group::total)))
                .toList();
    }

    private static long sum(List<Group> groups, ToLongFunction<Group> figure) {
        return groups.stream().mapToLong(figure).sum();
    }
}
