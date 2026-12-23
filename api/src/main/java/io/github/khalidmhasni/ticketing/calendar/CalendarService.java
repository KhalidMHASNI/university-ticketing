package io.github.khalidmhasni.ticketing.calendar;

import java.time.Duration;
import java.util.Comparator;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import io.github.khalidmhasni.ticketing.calendar.Calendar.DayOff;
import io.github.khalidmhasni.ticketing.calendar.Calendar.Hours;
import io.github.khalidmhasni.ticketing.calendar.Calendar.Period;

/** Each change replaces one part and gives the open tickets their new due dates, together or not at all. */
@Service
class CalendarService {

    /** With hardly any working time, due dates would be centuries away and endless to calculate. */
    private static final Duration SHORTEST_WEEK = Duration.ofHours(5);

    private final CalendarRepository calendar;

    CalendarService(CalendarRepository calendar) {
        this.calendar = calendar;
    }

    Calendar get() {
        return calendar.find();
    }

    @Transactional
    Calendar setSchedule(int expectedVersion, List<Hours> schedule) {
        if (workingTime(schedule).compareTo(SHORTEST_WEEK) < 0) {
            throw invalid("The normal week needs at least 5 working hours");
        }
        return change(expectedVersion, () -> calendar.replaceSchedule(schedule));
    }

    @Transactional
    Calendar setPeriods(int expectedVersion, List<Period> periods) {
        periods.forEach(period -> workingTime(period.schedule()));
        return change(expectedVersion, () -> calendar.replacePeriods(periods));
    }

    @Transactional
    Calendar setDaysOff(int expectedVersion, List<DayOff> daysOff) {
        return change(expectedVersion, () -> calendar.replaceDaysOff(daysOff));
    }

    private Calendar change(int expectedVersion, Runnable replacement) {
        if (!calendar.raiseVersion(expectedVersion)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The calendar was changed by someone else");
        }
        replacement.run();
        calendar.updateDueDates();
        return calendar.find();
    }

    /** Refuses hours that end before they start or that overlap. */
    private static Duration workingTime(List<Hours> schedule) {
        var sorted = schedule.stream().sorted(Comparator.comparing(Hours::day).thenComparing(Hours::opens)).toList();
        var total = Duration.ZERO;
        Hours previous = null;
        for (var hours : sorted) {
            if (!hours.closes().isAfter(hours.opens())) {
                throw invalid("Closing time must be after opening time");
            }
            if (previous != null && previous.day() == hours.day() && hours.opens().isBefore(previous.closes())) {
                throw invalid("Working hours of the same day overlap");
            }
            total = total.plus(Duration.between(hours.opens(), hours.closes()));
            previous = hours;
        }
        return total;
    }

    private static ResponseStatusException invalid(String detail) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, detail);
    }
}
