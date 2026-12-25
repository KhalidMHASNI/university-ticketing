package io.github.khalidmhasni.ticketing.service;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class ServiceRepository {

    private final JdbcClient jdbc;

    ServiceRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<Service> findAll(boolean includeInactive) {
        return jdbc.sql("SELECT * FROM service WHERE active OR :includeInactive ORDER BY position, name_fr, id")
                .param("includeInactive", includeInactive)
                .query(Service.class)
                .list();
    }

    /** Also of one that is no longer offered. */
    public List<Point> findPoints(UUID id) {
        return jdbc.sql("SELECT * FROM service WHERE id = :id").param("id", id).query(Service.class).single().points();
    }

    /** Whether a new ticket may ask for it. */
    public boolean isActive(UUID id) {
        return jdbc.sql("SELECT EXISTS (SELECT FROM service WHERE id = :id AND active)")
                .param("id", id)
                .query(Boolean.class)
                .single();
    }

    Service create(Service service) {
        return write("""
                INSERT INTO service (name_fr, name_ar, name_en, description_fr, description_ar, description_en,
                                     hint_fr, hint_ar, hint_en, category, priority, icon, position, active)
                VALUES (:nameFr, :nameAr, :nameEn, :descriptionFr, :descriptionAr, :descriptionEn,
                        :hintFr, :hintAr, :hintEn, :category, :priority, :icon, :position, :active)
                RETURNING *
                """, null, service).orElseThrow();
    }

    Optional<Service> update(UUID id, Service service) {
        return write("""
                UPDATE service SET name_fr = :nameFr, name_ar = :nameAr, name_en = :nameEn,
                    description_fr = :descriptionFr, description_ar = :descriptionAr, description_en = :descriptionEn,
                    hint_fr = :hintFr, hint_ar = :hintAr, hint_en = :hintEn,
                    category = :category, priority = :priority, icon = :icon, position = :position, active = :active,
                    version = :version
                WHERE id = :id
                RETURNING *
                """, id, service);
    }

    private Optional<Service> write(String sql, UUID id, Service service) {
        return jdbc.sql(sql)
                .param("id", id)
                .param("nameFr", service.nameFr())
                .param("nameAr", service.nameAr())
                .param("nameEn", service.nameEn())
                .param("descriptionFr", service.descriptionFr())
                .param("descriptionAr", service.descriptionAr())
                .param("descriptionEn", service.descriptionEn())
                .param("hintFr", service.hintFr())
                .param("hintAr", service.hintAr())
                .param("hintEn", service.hintEn())
                .param("category", service.category().name())
                .param("priority", service.priority().name())
                .param("icon", service.icon().name())
                .param("position", service.position())
                .param("active", service.active())
                .param("version", service.version())
                .query(Service.class)
                .optional();
    }
}
