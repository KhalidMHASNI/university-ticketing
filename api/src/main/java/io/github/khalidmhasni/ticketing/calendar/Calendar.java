package io.github.khalidmhasni.ticketing.calendar;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** The working time, in days and hours of Morocco. The database checks the dates and that periods do not overlap. */
record Calendar(int version, List<Hours> schedule, List<Period> periods, List<DayOff> daysOff) {

    record Hours(
            @NotNull DayOfWeek day,
            @NotNull @JsonFormat(pattern = "HH:mm") LocalTime opens,
            @NotNull @JsonFormat(pattern = "HH:mm") LocalTime closes) {
    }

    record Period(
            @NotBlank @Size(max = 100) String nameFr,
            @NotBlank @Size(max = 100) String nameAr,
            @NotBlank @Size(max = 100) String nameEn,
            @NotNull LocalDate startsOn,
            @NotNull LocalDate endsOn,
            @NotNull @Size(max = 28) List<@NotNull @Valid Hours> schedule) {
    }

    /** Only the month and the day of a yearly one count. */
    record DayOff(
            @NotBlank @Size(max = 100) String nameFr,
            @NotBlank @Size(max = 100) String nameAr,
            @NotBlank @Size(max = 100) String nameEn,
            @NotNull LocalDate date,
            @NotNull Boolean yearly) {
    }
}
