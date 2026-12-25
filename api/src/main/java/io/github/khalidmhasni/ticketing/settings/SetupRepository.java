package io.github.khalidmhasni.ticketing.settings;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The database is delivered with examples of nearly everything, so only the audit log knows what somebody has done. */
@Repository
class SetupRepository {

    private final JdbcClient jdbc;

    SetupRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Setup find() {
        return jdbc.sql("""
                        SELECT EXISTS (SELECT FROM entity)
                                   AND EXISTS (SELECT FROM audit_log WHERE path LIKE '/api/entities%') AS entities,
                               EXISTS (SELECT FROM app_user WHERE role = 'REQUESTER' AND entity_id IS NOT NULL) AS people,
                               EXISTS (SELECT FROM audit_log WHERE path LIKE '/api/calendar/%') AS calendar,
                               EXISTS (SELECT FROM audit_log WHERE path = '/api/settings/sla') AS time_limits,
                               EXISTS (SELECT FROM article WHERE published)
                                   AND EXISTS (SELECT FROM audit_log WHERE path LIKE '/api/articles%') AS article,
                               (SELECT count(*) FROM app_user WHERE role = 'REQUESTER' AND entity_id IS NULL) AS unattached
                        """)
                .query(Setup.class)
                .single();
    }
}
