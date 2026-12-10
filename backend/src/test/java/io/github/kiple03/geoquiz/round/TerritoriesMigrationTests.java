package io.github.kiple03.geoquiz.round;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Migration V9 (ADR 0027) marks every round saved before it as asked with territories: they were
 * played with every place included. Runs the migrations into a schema of its own, up to V8, adds a
 * round, then runs V9. Same context as RoundApiTests, so it shares its database container.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class TerritoriesMigrationTests {

  private static final String SCHEMA = "territories_migration";

  @Autowired private DataSource dataSource;
  @Autowired private JdbcClient jdbc;

  @BeforeEach
  @AfterEach
  void noSchema() {
    jdbc.sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE").update();
  }

  private Flyway flyway(String target) {
    return Flyway.configure()
        .dataSource(dataSource)
        .schemas(SCHEMA)
        .locations("classpath:db/migration")
        .target(target)
        .load();
  }

  @Test
  void existingRoundsWereAskedWithTerritories() {
    flyway("8").migrate();
    long user =
        jdbc.sql(
                "INSERT INTO "
                    + SCHEMA
                    + ".users (username, password_hash) VALUES ('migrated', 'x') RETURNING id")
            .query(Long.class)
            .single();
    jdbc.sql(
            "INSERT INTO "
                + SCHEMA
                + """
                .rounds (user_id, client_round_id, mode_id, answer_method, regions, score,
                         total, started_at, finished_at, duration_ms)
                VALUES (:user, gen_random_uuid(), 'map-click', 'click', '{}', 2, 2,
                        '2026-12-01T10:00:00Z', '2026-12-01T10:00:41Z', 41000)
                """)
        .param("user", user)
        .update();

    flyway("latest").migrate();

    assertThat(
            jdbc.sql("SELECT territories FROM " + SCHEMA + ".rounds").query(Boolean.class).single())
        .isTrue();
  }
}
