package io.github.khalidmhasni.ticketing.template;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class TemplateRepository {

    private final JdbcClient jdbc;

    TemplateRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<Template> findAll() {
        return jdbc.sql("SELECT * FROM template ORDER BY title, id").query(Template.class).list();
    }

    Template create(Template template) {
        return jdbc.sql("INSERT INTO template (title, body) VALUES (:title, :body) RETURNING *")
                .paramSource(template)
                .query(Template.class)
                .single();
    }

    Optional<Template> update(UUID id, Template template) {
        return jdbc.sql("""
                        UPDATE template SET title = :title, body = :body, version = :version WHERE id = :id
                        RETURNING *
                        """)
                .param("id", id)
                .param("title", template.title())
                .param("body", template.body())
                .param("version", template.version())
                .query(Template.class)
                .optional();
    }

    /** False if there is none with this id. */
    boolean delete(UUID id) {
        return jdbc.sql("DELETE FROM template WHERE id = :id").param("id", id).update() == 1;
    }
}
