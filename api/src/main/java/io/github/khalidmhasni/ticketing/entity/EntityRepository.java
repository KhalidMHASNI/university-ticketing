package io.github.khalidmhasni.ticketing.entity;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import io.github.khalidmhasni.ticketing.entity.EntityController.EntityNames;

@Repository
class EntityRepository {

    private final JdbcClient jdbc;

    EntityRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<Entity> findAll() {
        return jdbc.sql("SELECT * FROM entity ORDER BY name_fr, id").query(Entity.class).list();
    }

    Entity create(EntityNames names) {
        return jdbc.sql("""
                        INSERT INTO entity (name_fr, name_ar, name_en) VALUES (:nameFr, :nameAr, :nameEn)
                        RETURNING *
                        """)
                .paramSource(names)
                .query(Entity.class)
                .single();
    }

    Optional<Entity> update(UUID id, EntityNames names) {
        return jdbc.sql("""
                        UPDATE entity SET name_fr = :nameFr, name_ar = :nameAr, name_en = :nameEn WHERE id = :id
                        RETURNING *
                        """)
                .param("id", id)
                .param("nameFr", names.nameFr())
                .param("nameAr", names.nameAr())
                .param("nameEn", names.nameEn())
                .query(Entity.class)
                .optional();
    }

    /** False if there is none. The foreign keys refuse one that still has people or tickets, whoever comes in between. */
    boolean delete(UUID id) {
        return jdbc.sql("DELETE FROM entity WHERE id = :id").param("id", id).update() > 0;
    }
}
