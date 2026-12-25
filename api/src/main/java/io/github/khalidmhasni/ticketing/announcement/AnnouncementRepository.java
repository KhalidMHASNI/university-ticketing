package io.github.khalidmhasni.ticketing.announcement;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class AnnouncementRepository {

    private final JdbcClient jdbc;

    AnnouncementRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Most serious first, then newest. Without the hidden ones, only those shown now. */
    List<Announcement> findAll(boolean includeHidden) {
        return jdbc.sql("""
                        SELECT * FROM announcement
                        WHERE :includeHidden OR (starts_at <= now() AND (ends_at IS NULL OR ends_at > now()))
                        ORDER BY array_position(ARRAY['OUTAGE', 'WARNING', 'INFO'], level), starts_at DESC, id
                        """)
                .param("includeHidden", includeHidden)
                .query(Announcement.class)
                .list();
    }

    Announcement create(Announcement announcement) {
        return write("""
                INSERT INTO announcement (level, text_fr, text_ar, text_en, starts_at, ends_at)
                VALUES (:level, :textFr, :textAr, :textEn, :startsAt, :endsAt)
                RETURNING *
                """, null, announcement).orElseThrow();
    }

    Optional<Announcement> update(UUID id, Announcement announcement) {
        return write("""
                UPDATE announcement SET level = :level, text_fr = :textFr, text_ar = :textAr, text_en = :textEn,
                    starts_at = :startsAt, ends_at = :endsAt, version = :version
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
                .param("version", announcement.version())
                .query(Announcement.class)
                .optional();
    }

    /** False if there is none with this id. */
    boolean delete(UUID id) {
        return jdbc.sql("DELETE FROM announcement WHERE id = :id").param("id", id).update() == 1;
    }
}
