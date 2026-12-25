package io.github.khalidmhasni.ticketing.announcement;

import java.sql.Types;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.SimplePropertyRowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import io.github.khalidmhasni.ticketing.announcement.Announcement.ForCaller;
import io.github.khalidmhasni.ticketing.ticket.Caller;

@Repository
class AnnouncementRepository {

    private static final RowMapper<Announcement> ANNOUNCEMENT = new SimplePropertyRowMapper<>(Announcement.class);

    private final JdbcClient jdbc;

    AnnouncementRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Most serious first, then newest. Without the hidden ones, only those shown now. */
    List<ForCaller> findAll(Caller caller, boolean includeHidden) {
        return jdbc.sql("""
                        SELECT a.id, a.level, a.text_fr, a.text_ar, a.text_en, a.starts_at, a.ends_at,
                            CASE WHEN :staff THEN a.main_number END AS main_number,
                            NOT :staff AND :attached AND mine.number IS NULL
                                AND main.status IN ('NEW', 'IN_PROGRESS', 'WAITING') AND main.main_number IS NULL AS can_report,
                            mine.number AS ticket_number
                        FROM announcement a LEFT JOIN ticket main ON main.number = a.main_number
                        LEFT JOIN LATERAL (
                            SELECT min(number) AS number FROM ticket
                            WHERE requester_id = :callerId AND entity_id = :entityId
                                AND (announcement_id = a.id OR main_number = a.main_number OR number = a.main_number)
                        ) AS mine ON NOT :staff
                        WHERE :includeHidden OR (starts_at <= now() AND (ends_at IS NULL OR ends_at > now()))
                        ORDER BY array_position(ARRAY['OUTAGE', 'WARNING', 'INFO'], level), starts_at DESC, id
                        """)
                .param("includeHidden", includeHidden)
                .param("staff", caller.isStaff())
                .param("attached", caller.entityId() != null)
                .param("callerId", caller.id())
                .param("entityId", caller.entityId(), Types.OTHER)
                .query((row, rowNumber) -> new ForCaller(ANNOUNCEMENT.mapRow(row, rowNumber),
                        row.getBoolean("can_report"), row.getObject("ticket_number", Long.class)))
                .list();
    }

    /** One that is shown now. */
    Optional<Announcement> findShown(UUID id) {
        return jdbc.sql("""
                        SELECT * FROM announcement
                        WHERE id = :id AND starts_at <= now() AND (ends_at IS NULL OR ends_at > now())
                        """)
                .param("id", id)
                .query(Announcement.class)
                .optional();
    }

    /** Whether the announcement is about this ticket already, or others may be linked to it. */
    boolean canBeAbout(UUID id, long mainNumber) {
        return jdbc.sql("""
                        SELECT EXISTS (SELECT FROM announcement WHERE id = :id AND main_number = :mainNumber)
                            OR EXISTS (SELECT FROM ticket WHERE number = :mainNumber AND main_number IS NULL
                                AND status IN ('NEW', 'IN_PROGRESS', 'WAITING'))
                        """)
                .param("id", id, Types.OTHER)
                .param("mainNumber", mainNumber)
                .query(Boolean.class)
                .single();
    }

    Announcement create(Announcement announcement) {
        return write("""
                INSERT INTO announcement (level, text_fr, text_ar, text_en, starts_at, ends_at, main_number)
                VALUES (:level, :textFr, :textAr, :textEn, :startsAt, :endsAt, :mainNumber)
                RETURNING *
                """, null, announcement).orElseThrow();
    }

    Optional<Announcement> update(UUID id, Announcement announcement) {
        return write("""
                UPDATE announcement SET level = :level, text_fr = :textFr, text_ar = :textAr, text_en = :textEn,
                    starts_at = :startsAt, ends_at = :endsAt, main_number = :mainNumber
                WHERE id = :id
                RETURNING *
                """, id, announcement);
    }

    private Optional<Announcement> write(String sql, UUID id, Announcement announcement) {
        return jdbc.sql(sql)
                .param("id", id)
                .param("level", announcement.level().name())
                .param("textFr", announcement.textFr())
                .param("textAr", announcement.textAr())
                .param("textEn", announcement.textEn())
                .param("startsAt", announcement.startsAt())
                .param("endsAt", announcement.endsAt())
                .param("mainNumber", announcement.mainNumber(), Types.BIGINT)
                .query(Announcement.class)
                .optional();
    }

    /** False if there is none with this id. */
    boolean delete(UUID id) {
        return jdbc.sql("DELETE FROM announcement WHERE id = :id").param("id", id).update() == 1;
    }
}
