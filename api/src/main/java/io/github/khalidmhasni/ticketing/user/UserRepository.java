package io.github.khalidmhasni.ticketing.user;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Stream;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import io.github.khalidmhasni.ticketing.entity.Entity;

@Repository
public class UserRepository {

    private static final String SELECT_USER = """
            SELECT u.id, u.name, u.email, u.role, u.entity_id, e.name_fr, e.name_ar, e.name_en
            FROM app_user u LEFT JOIN entity e ON e.id = u.entity_id
            """;

    private static final String SELECT_REQUESTER = """
            SELECT u.id, u.name, u.entity_id, e.name_fr, e.name_ar, e.name_en
            FROM app_user u JOIN entity e ON e.id = u.entity_id
            WHERE u.role = 'REQUESTER'
            """;

    private final JdbcClient jdbc;

    UserRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Creates or refreshes the profile. The entity is left alone: Keycloak does not know it.
     * An unchanged profile is not touched at all, because even a conflict that changes nothing locks the row on disk.
     */
    public void save(UUID id, String name, String email, Role role) {
        jdbc.sql("""
                        INSERT INTO app_user (id, name, email, role)
                        SELECT :id, :name, :email, :role
                        WHERE NOT EXISTS (
                            SELECT FROM app_user
                            WHERE id = :id AND (name, email, role) IS NOT DISTINCT FROM (:name, :email, :role))
                        ON CONFLICT (id) DO UPDATE
                        SET name = excluded.name, email = excluded.email, role = excluded.role
                        """)
                .param("id", id)
                .param("name", name)
                .param("email", email)
                .param("role", role.name())
                .update();
    }

    public Optional<User> find(UUID id) {
        return jdbc.sql(SELECT_USER + "WHERE u.id = :id")
                .param("id", id)
                .query(UserRepository::toUser)
                .optional();
    }

    List<User> findAll() {
        return jdbc.sql(SELECT_USER + "ORDER BY u.name, u.id").query(UserRepository::toUser).list();
    }

    /** Users who can be assigned a ticket. */
    public List<Person> findAgents() {
        return jdbc.sql("SELECT id, name FROM app_user WHERE role IN ('AGENT', 'ADMIN') ORDER BY name, id")
                .query(Person.class)
                .list();
    }

    /** The first 20 whose name has all of these words, in any order. */
    public List<Requester> findRequesters(String words) {
        var patterns = Stream.of(words.strip().split("\\s+"))
                .map(word -> "%" + word.replaceAll("[\\\\%_]", "\\\\$0") + "%").toArray(String[]::new);
        return jdbc.sql(SELECT_REQUESTER + """
                        AND NOT EXISTS (SELECT FROM unnest(:patterns) AS pattern
                                        WHERE searchable(u.name) NOT LIKE searchable(pattern))
                        ORDER BY u.name, u.id LIMIT 20
                        """)
                .param("patterns", patterns)
                .query(UserRepository::toRequester)
                .list();
    }

    /** Empty also for an agent and for someone without an entity: neither can have a ticket opened for them. */
    public Optional<Requester> findRequester(UUID id) {
        return jdbc.sql(SELECT_REQUESTER + "AND u.id = :id")
                .param("id", id)
                .query(UserRepository::toRequester)
                .optional();
    }

    void setEntity(UUID id, UUID entityId) {
        jdbc.sql("UPDATE app_user SET entity_id = :entityId WHERE id = :id")
                .param("id", id)
                .param("entityId", entityId)
                .update();
    }

    private static Requester toRequester(ResultSet row, int rowNumber) throws SQLException {
        return new Requester(row.getObject("id", UUID.class), row.getString("name"), new Entity(
                row.getObject("entity_id", UUID.class), row.getString("name_fr"), row.getString("name_ar"), row.getString("name_en")));
    }

    private static User toUser(ResultSet row, int rowNumber) throws SQLException {
        var entityId = row.getObject("entity_id", UUID.class);
        var entity = entityId == null ? null : new Entity(
                entityId, row.getString("name_fr"), row.getString("name_ar"), row.getString("name_en"));
        return new User(row.getObject("id", UUID.class), row.getString("name"), row.getString("email"),
                Role.valueOf(row.getString("role")), entity);
    }
}
