package io.github.khalidmhasni.ticketing.article;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import io.github.khalidmhasni.ticketing.article.Proposal.Language;
import io.github.khalidmhasni.ticketing.article.ProposalController.NewProposal;
import io.github.khalidmhasni.ticketing.ticket.Category;
import io.github.khalidmhasni.ticketing.user.Person;

@Repository
class ProposalRepository {

    private final JdbcClient jdbc;

    ProposalRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** False if there is one from this ticket already. */
    boolean create(long ticketNumber, UUID proposedBy, NewProposal proposal) {
        return jdbc.sql("""
                        INSERT INTO article_proposal (ticket_number, language, title, body, proposed_by)
                        VALUES (:number, :language, :title, :body, :proposedBy)
                        ON CONFLICT (ticket_number) DO NOTHING
                        """)
                .param("number", ticketNumber)
                .param("language", proposal.language().name())
                .param("title", proposal.title())
                .param("body", proposal.body())
                .param("proposedBy", proposedBy)
                .update() == 1;
    }

    boolean exists(long ticketNumber) {
        return jdbc.sql("SELECT EXISTS (SELECT FROM article_proposal WHERE ticket_number = :number)")
                .param("number", ticketNumber)
                .query(Boolean.class)
                .single();
    }

    /** The oldest first: they have waited longest. */
    List<Proposal> findAll() {
        return jdbc.sql("""
                        SELECT p.*, t.category, u.name FROM article_proposal p
                        JOIN ticket t ON t.number = p.ticket_number JOIN app_user u ON u.id = p.proposed_by
                        ORDER BY p.at, p.id
                        """)
                .query((row, rowNumber) -> new Proposal(row.getObject("id", UUID.class), row.getLong("ticket_number"),
                        Category.valueOf(row.getString("category")), Language.valueOf(row.getString("language")),
                        row.getString("title"), row.getString("body"),
                        new Person(row.getObject("proposed_by", UUID.class), row.getString("name")),
                        row.getObject("at", OffsetDateTime.class)))
                .list();
    }

    boolean delete(UUID id) {
        return jdbc.sql("DELETE FROM article_proposal WHERE id = :id").param("id", id).update() == 1;
    }
}
