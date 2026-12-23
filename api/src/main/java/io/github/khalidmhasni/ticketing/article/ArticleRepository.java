package io.github.khalidmhasni.ticketing.article;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import io.github.khalidmhasni.ticketing.ticket.Category;

@Repository
class ArticleRepository {

    private final JdbcClient jdbc;

    ArticleRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Articles with the text in a title or a body, in any language; the category may be null.
     * The collation is explicit, so that ignoring case does not depend on the locale of the database.
     */
    // shortcut: reads every article for each search, add a trigram index beyond a few hundred of them
    List<Article> find(String text, Category category, boolean includeDrafts) {
        return jdbc.sql("""
                        SELECT * FROM article
                        WHERE (published OR :includeDrafts)
                          AND (:category::text IS NULL OR category = :category)
                          AND EXISTS (
                              SELECT FROM unnest(ARRAY[title_fr, title_ar, title_en, body_fr, body_ar, body_en]) part
                              WHERE strpos(lower(part COLLATE "fr-x-icu"), lower(:text COLLATE "fr-x-icu")) > 0)
                        ORDER BY title_fr, id
                        """)
                .param("includeDrafts", includeDrafts)
                .param("category", category == null ? null : category.name())
                .param("text", text)
                .query(Article.class)
                .list();
    }

    Article create(Article article) {
        return write("""
                INSERT INTO article (category, title_fr, title_ar, title_en, body_fr, body_ar, body_en, published)
                VALUES (:category, :titleFr, :titleAr, :titleEn, :bodyFr, :bodyAr, :bodyEn, :published)
                RETURNING *
                """, null, article).orElseThrow();
    }

    Optional<Article> update(UUID id, Article article) {
        return write("""
                UPDATE article SET category = :category, title_fr = :titleFr, title_ar = :titleAr, title_en = :titleEn,
                    body_fr = :bodyFr, body_ar = :bodyAr, body_en = :bodyEn, published = :published
                WHERE id = :id
                RETURNING *
                """, id, article);
    }

    private Optional<Article> write(String sql, UUID id, Article article) {
        return jdbc.sql(sql)
                .param("id", id)
                .param("category", article.category().name())
                .param("titleFr", article.titleFr())
                .param("titleAr", article.titleAr())
                .param("titleEn", article.titleEn())
                .param("bodyFr", article.bodyFr())
                .param("bodyAr", article.bodyAr())
                .param("bodyEn", article.bodyEn())
                .param("published", article.published())
                .query(Article.class)
                .optional();
    }

    /** False if there is none with this id. */
    boolean delete(UUID id) {
        return jdbc.sql("DELETE FROM article WHERE id = :id").param("id", id).update() == 1;
    }
}
