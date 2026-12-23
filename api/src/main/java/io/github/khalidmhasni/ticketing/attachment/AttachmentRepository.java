package io.github.khalidmhasni.ticketing.attachment;

import java.io.InputStream;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.core.support.SqlBinaryValue;
import org.springframework.stereotype.Repository;

import io.github.khalidmhasni.ticketing.user.Person;

@Repository
public class AttachmentRepository {

    /** octet_length() knows the size of a stored file without reading it. */
    private static final String SELECT_ATTACHMENT = """
            SELECT a.id, a.file_name, a.content_type, octet_length(a.content) AS size,
                   a.author_id, u.name AS author_name, a.internal, a.created_at
            FROM attachment a JOIN app_user u ON u.id = a.author_id
            WHERE a.ticket_number = :ticketNumber AND (:includeInternal OR NOT a.internal)
            """;

    private final JdbcClient jdbc;

    AttachmentRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<Attachment> findAll(long ticketNumber, boolean includeInternal) {
        return jdbc.sql(SELECT_ATTACHMENT + "ORDER BY a.created_at, a.id")
                .param("ticketNumber", ticketNumber)
                .param("includeInternal", includeInternal)
                .query(AttachmentRepository::toAttachment)
                .list();
    }

    Optional<Attachment> find(long ticketNumber, UUID id, boolean includeInternal) {
        return jdbc.sql(SELECT_ATTACHMENT + "AND a.id = :id")
                .param("ticketNumber", ticketNumber)
                .param("includeInternal", includeInternal)
                .param("id", id)
                .query(AttachmentRepository::toAttachment)
                .optional();
    }

    long count(long ticketNumber, boolean internal) {
        return jdbc.sql("SELECT count(*) FROM attachment WHERE ticket_number = :ticketNumber AND internal = :internal")
                .param("ticketNumber", ticketNumber)
                .param("internal", internal)
                .query(Long.class)
                .single();
    }

    void add(long ticketNumber, UUID authorId, String fileName, FileType type, boolean internal,
            InputStream content, long size) {
        jdbc.sql("""
                        INSERT INTO attachment (ticket_number, author_id, file_name, content_type, internal, content)
                        VALUES (:ticketNumber, :authorId, :fileName, :contentType, :internal, :content)
                        """)
                .param("ticketNumber", ticketNumber)
                .param("authorId", authorId)
                .param("fileName", fileName)
                .param("contentType", type.mediaType)
                .param("internal", internal)
                .param("content", new SqlBinaryValue(content, size))
                .update();
    }

    /** At most [length] bytes from the offset. Fails if the file was deleted in the meantime. */
    byte[] read(UUID id, long offset, int length) {
        return jdbc.sql("SELECT substring(content FROM :start FOR :length) FROM attachment WHERE id = :id")
                .param("start", (int) offset + 1)
                .param("length", length)
                .param("id", id)
                .query(byte[].class)
                .single();
    }

    void delete(UUID id) {
        jdbc.sql("DELETE FROM attachment WHERE id = :id").param("id", id).update();
    }

    private static Attachment toAttachment(ResultSet row, int rowNumber) throws SQLException {
        return new Attachment(row.getObject("id", UUID.class), row.getString("file_name"),
                row.getString("content_type"), row.getLong("size"),
                new Person(row.getObject("author_id", UUID.class), row.getString("author_name")),
                row.getBoolean("internal"), row.getObject("created_at", OffsetDateTime.class));
    }
}
