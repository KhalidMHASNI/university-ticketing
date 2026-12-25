package io.github.khalidmhasni.ticketing.article;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import io.github.khalidmhasni.ticketing.article.UsefulnessController.Feedback;
import io.github.khalidmhasni.ticketing.article.UsefulnessController.MissedSearch;

@Repository
class UsefulnessRepository {

    private final JdbcClient jdbc;

    UsefulnessRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** False if no such article is published. */
    boolean judge(UUID articleId, UUID userId, boolean helpful) {
        return jdbc.sql("""
                        INSERT INTO article_feedback (article_id, user_id, helpful)
                        SELECT id, :userId, :helpful FROM article WHERE id = :articleId AND published
                        ON CONFLICT (article_id, user_id) DO UPDATE SET helpful = excluded.helpful, at = now()
                        """)
                .param("articleId", articleId)
                .param("userId", userId)
                .param("helpful", helpful)
                .update() == 1;
    }

    /** Of the last 90 days, so that an article that was improved gets another chance. Those without an opinion are left out. */
    List<Feedback> findFeedback() {
        return jdbc.sql("""
                        SELECT article_id, count(*) FILTER (WHERE helpful) AS helpful,
                               count(*) FILTER (WHERE NOT helpful) AS not_helpful
                        FROM article_feedback WHERE at > now() - interval '90 days' GROUP BY article_id
                        """)
                .query(Feedback.class)
                .list();
    }

    /** Forgets those that nobody has looked for in the last 90 days. */
    void addMissed(String words) {
        jdbc.sql("""
                        WITH old AS (DELETE FROM missed_search WHERE last_at < now() - interval '90 days')
                        INSERT INTO missed_search (folded, words) VALUES (searchable(:words), :words)
                        ON CONFLICT (folded) DO UPDATE SET times = missed_search.times + 1, last_at = now()
                        """)
                .param("words", words)
                .update();
    }

    List<MissedSearch> findMissed() {
        return jdbc.sql("SELECT id, words, times, last_at FROM missed_search ORDER BY times DESC, last_at DESC LIMIT 20")
                .query(MissedSearch.class)
                .list();
    }

    boolean deleteMissed(UUID id) {
        return jdbc.sql("DELETE FROM missed_search WHERE id = :id").param("id", id).update() == 1;
    }
}
