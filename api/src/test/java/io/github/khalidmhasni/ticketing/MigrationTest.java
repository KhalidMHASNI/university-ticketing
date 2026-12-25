package io.github.khalidmhasni.ticketing;

import java.sql.Connection;
import java.sql.SQLException;

import javax.sql.DataSource;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.assertj.core.api.Assertions.assertThat;

class MigrationTest extends ApiTest {

    @Autowired
    private Flyway flyway;

    @Autowired
    private DataSource requests;

    /** On a filled database a migration takes minutes. Requests keep their limits. */
    @Test
    void migrationsMayTakeLongerThanRequests() throws Exception {
        try (var migration = flyway.getConfiguration().getDataSource().getConnection();
                var request = requests.getConnection()) {
            assertThat(statementTimeout(migration)).isEqualTo("0");
            assertThat(migration.getNetworkTimeout()).isZero();
            assertThat(statementTimeout(request)).isEqualTo("15s");
            assertThat(request.getNetworkTimeout()).isEqualTo(20_000);
        }
    }

    private static String statementTimeout(Connection connection) throws SQLException {
        try (var statement = connection.createStatement(); var row = statement.executeQuery("SHOW statement_timeout")) {
            row.next();
            return row.getString(1);
        }
    }
}
