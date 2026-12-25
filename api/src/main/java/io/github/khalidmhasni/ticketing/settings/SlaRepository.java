package io.github.khalidmhasni.ticketing.settings;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class SlaRepository {

    private final JdbcClient jdbc;

    SlaRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Sla find() {
        return jdbc.sql("""
                        SELECT max(hours) FILTER (WHERE priority = 'URGENT') AS urgent,
                               max(hours) FILTER (WHERE priority = 'HIGH') AS high,
                               max(hours) FILTER (WHERE priority = 'NORMAL') AS normal,
                               max(hours) FILTER (WHERE priority = 'LOW') AS low,
                               max(version) AS version
                        FROM sla
                        """)
                .query(Sla.class)
                .single();
    }

    /** An upsert locks the rows in the order of VALUES, so that two administrators cannot block or mix each other. */
    void save(Sla sla) {
        jdbc.sql("""
                        INSERT INTO sla (priority, hours, version)
                        VALUES ('URGENT', :urgent, :version), ('HIGH', :high, :version),
                               ('NORMAL', :normal, :version), ('LOW', :low, :version)
                        ON CONFLICT (priority) DO UPDATE SET hours = excluded.hours, version = excluded.version
                        """)
                .param("urgent", sla.urgent())
                .param("high", sla.high())
                .param("normal", sla.normal())
                .param("low", sla.low())
                .param("version", sla.version())
                .update();
    }
}
