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
                               max(hours) FILTER (WHERE priority = 'LOW') AS low
                        FROM sla
                        """)
                .query(Sla.class)
                .single();
    }

    /** An upsert locks the rows in the order of VALUES, so that two administrators cannot block or mix each other. */
    void save(Sla sla) {
        jdbc.sql("""
                        INSERT INTO sla (priority, hours)
                        VALUES ('URGENT', :urgent), ('HIGH', :high), ('NORMAL', :normal), ('LOW', :low)
                        ON CONFLICT (priority) DO UPDATE SET hours = excluded.hours
                        """)
                .param("urgent", sla.urgent())
                .param("high", sla.high())
                .param("normal", sla.normal())
                .param("low", sla.low())
                .update();
    }
}
