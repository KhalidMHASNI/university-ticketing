package io.github.khalidmhasni.ticketing.calendar;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import io.github.khalidmhasni.ticketing.calendar.Calendar.DayOff;
import io.github.khalidmhasni.ticketing.calendar.Calendar.Hours;
import io.github.khalidmhasni.ticketing.calendar.Calendar.Period;

@Repository
class CalendarRepository {

    private final JdbcClient jdbc;

    CalendarRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** The version is read first: if a change comes in between, it is outdated and the next change is refused. */
    Calendar find() {
        var version = jdbc.sql("SELECT version FROM calendar").query(Integer.class).single();
        var periods = jdbc.sql("SELECT * FROM calendar_period ORDER BY starts_on")
                .query((row, rowNumber) -> new Period(row.getString("name_fr"), row.getString("name_ar"),
                        row.getString("name_en"), row.getObject("starts_on", LocalDate.class),
                        row.getObject("ends_on", LocalDate.class), findHours(row.getInt("id"))))
                .list();
        var daysOff = jdbc.sql("""
                        SELECT * FROM day_off
                        ORDER BY yearly DESC, CASE WHEN yearly THEN to_char(date, 'MMDD') END, date, name_fr
                        """)
                .query(DayOff.class)
                .list();
        return new Calendar(version, findHours(null), periods, daysOff);
    }

    /** Null for the normal week. */
    private List<Hours> findHours(Integer periodId) {
        return jdbc.sql("""
                        SELECT * FROM working_hours WHERE period_id IS NOT DISTINCT FROM :periodId::integer
                        ORDER BY weekday, opens
                        """)
                .param("periodId", periodId)
                .query(CalendarRepository::toHours)
                .list();
    }

    /**
     * False if the version is no longer the expected one. Locks the calendar until the end of the transaction,
     * against other administrators and against tickets that are about to get a due date.
     */
    boolean raiseVersion(int expected) {
        return jdbc.sql("UPDATE calendar SET version = version + 1 WHERE version = :expected")
                .param("expected", expected)
                .update() == 1;
    }

    void replaceSchedule(List<Hours> schedule) {
        jdbc.sql("DELETE FROM working_hours WHERE period_id IS NULL").update();
        addHours(null, schedule);
    }

    void replacePeriods(List<Period> periods) {
        jdbc.sql("DELETE FROM calendar_period").update();
        for (var period : periods) {
            var id = jdbc.sql("""
                            INSERT INTO calendar_period (name_fr, name_ar, name_en, starts_on, ends_on)
                            VALUES (:nameFr, :nameAr, :nameEn, :startsOn, :endsOn) RETURNING id
                            """)
                    .paramSource(period)
                    .query(Integer.class)
                    .single();
            addHours(id, period.schedule());
        }
    }

    void replaceDaysOff(List<DayOff> daysOff) {
        jdbc.sql("DELETE FROM day_off").update();
        for (var dayOff : daysOff) {
            jdbc.sql("""
                            INSERT INTO day_off (name_fr, name_ar, name_en, date, yearly)
                            VALUES (:nameFr, :nameAr, :nameEn, :date, :yearly)
                            """)
                    .paramSource(dayOff)
                    .update();
        }
    }

    void updateDueDates() {
        jdbc.sql("SELECT set_due_dates(NULL)").query((row, rowNumber) -> true).single();
    }

    private void addHours(Integer periodId, List<Hours> schedule) {
        for (var hours : schedule) {
            jdbc.sql("""
                            INSERT INTO working_hours (period_id, weekday, opens, closes)
                            VALUES (:periodId, :weekday, :opens, :closes)
                            """)
                    .param("periodId", periodId)
                    .param("weekday", hours.day().getValue())
                    .param("opens", hours.opens())
                    .param("closes", hours.closes())
                    .update();
        }
    }

    private static Hours toHours(ResultSet row, int rowNumber) throws SQLException {
        return new Hours(DayOfWeek.of(row.getInt("weekday")),
                row.getObject("opens", LocalTime.class), row.getObject("closes", LocalTime.class));
    }
}
