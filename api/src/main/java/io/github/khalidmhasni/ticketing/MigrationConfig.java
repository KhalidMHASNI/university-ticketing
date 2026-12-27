package io.github.khalidmhasni.ticketing;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.flyway.autoconfigure.FlywayConfigurationCustomizer;
import org.springframework.boot.jdbc.autoconfigure.JdbcConnectionDetails;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Migrations get connections of their own. Those of the pool have the time limits of requests, see application.yaml:
 * on a filled database a migration needs minutes, so the application would stop at every start.
 * With spring.flyway.user they also have a user of their own, who owns the tables. Then the one that serves requests
 * can neither change them nor switch off the protection of the audit log.
 */
@Configuration(proxyBeanMethods = false)
class MigrationConfig {

    @Bean
    FlywayConfigurationCustomizer migrateWithoutTimeLimits(JdbcConnectionDetails database,
            @Value("${spring.flyway.user:}") String owner, @Value("${spring.flyway.password:}") String password) {
        return owner.isBlank()
                ? flyway -> flyway.dataSource(database.getJdbcUrl(), database.getUsername(), database.getPassword())
                : flyway -> flyway.dataSource(database.getJdbcUrl(), owner, password);
    }
}
