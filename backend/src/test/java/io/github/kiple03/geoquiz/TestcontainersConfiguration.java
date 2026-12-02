package io.github.kiple03.geoquiz;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * A real PostgreSQL for tests, in Docker (ADR 0010: no H2). Import it in every test that loads the
 * application: {@code @Import(TestcontainersConfiguration.class)}. Flyway migrates it on startup.
 * Each distinct test context gets its own container, kept until the test run ends.
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

  /** Keep in step with the image in compose.yaml (the dev database). */
  static final String POSTGRES_IMAGE = "postgres:18-alpine";

  @Bean
  @ServiceConnection
  PostgreSQLContainer postgres() {
    return new PostgreSQLContainer(POSTGRES_IMAGE);
  }
}
