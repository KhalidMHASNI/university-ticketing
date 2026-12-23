package io.github.khalidmhasni.ticketing.calendar;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.github.khalidmhasni.ticketing.calendar.Calendar.DayOff;
import io.github.khalidmhasni.ticketing.calendar.Calendar.Hours;
import io.github.khalidmhasni.ticketing.calendar.Calendar.Period;

@RestController
@RequestMapping("/api/calendar")
class CalendarController {

    private final CalendarService calendar;

    CalendarController(CalendarService calendar) {
        this.calendar = calendar;
    }

    @GetMapping
    Calendar get() {
        return calendar.get();
    }

    @PutMapping("/schedule")
    Calendar setSchedule(@Valid @RequestBody NewSchedule change) {
        return calendar.setSchedule(change.version(), change.schedule());
    }

    @PutMapping("/periods")
    Calendar setPeriods(@Valid @RequestBody NewPeriods change) {
        return calendar.setPeriods(change.version(), change.periods());
    }

    @PutMapping("/days-off")
    Calendar setDaysOff(@Valid @RequestBody NewDaysOff change) {
        return calendar.setDaysOff(change.version(), change.daysOff());
    }

    record NewSchedule(@NotNull Integer version, @NotNull @Size(max = 28) List<@NotNull @Valid Hours> schedule) {
    }

    record NewPeriods(@NotNull Integer version, @NotNull @Size(max = 50) List<@NotNull @Valid Period> periods) {
    }

    /** Far fewer than the days of a year: yearly ones could otherwise leave no day to work. */
    record NewDaysOff(@NotNull Integer version, @NotNull @Size(max = 200) List<@NotNull @Valid DayOff> daysOff) {
    }
}
