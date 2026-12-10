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
 * Migration V8 (ADR 0026) gives rounds saved before it the time they were ranked by, from the start
 * to the end, and each answer the time its question was asked: when the one before was answered,
 * the first at the start. Runs the migrations into a schema of its own, up to V7, adds a round,
 * then runs V8. Same context as RoundApiTests, so it shares its database container.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class AnsweringTimeMigrationTests {

  private static final String SCHEMA = "answering_time_migration";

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
  void existingRoundsKeepTheirTimeAndAnswersGetWhenTheyWereAsked() {
    flyway("7").migrate();
    long user =
        jdbc.sql(
                "INSERT INTO "
                    + SCHEMA
                    + ".users (username, password_hash) VALUES ('migrated', 'x') RETURNING id")
            .query(Long.class)
            .single();
    long round =
        jdbc.sql(
                "INSERT INTO "
                    + SCHEMA
                    + """
                    .rounds (user_id, client_round_id, mode_id, answer_method, regions, score,
                             total, started_at, finished_at)
                    VALUES (:user, gen_random_uuid(), 'map-click', 'click', '{}', 2, 2,
                            '2026-12-01T10:00:00Z', '2026-12-01T10:00:41.25Z')
                    RETURNING id
                    """)
            .param("user", user)
            .query(Long.class)
            .single();
    for (int i = 0; i < 2; i++) {
      jdbc.sql(
              "INSERT INTO "
                  + SCHEMA
                  + """
                  .round_answers (round_id, position, target_id, answer, correct, answered_at)
                  VALUES (:round, :position, :target, :target, true,
                          CAST(:answeredAt AS timestamptz))
                  """)
          .param("round", round)
          .param("position", i)
          .param("target", i == 0 ? "FRA" : "DEU")
          .param("answeredAt", i == 0 ? "2026-12-01T10:00:10Z" : "2026-12-01T10:00:30Z")
          .update();
    }

    flyway("latest").migrate();

    assertThat(jdbc.sql("SELECT duration_ms FROM " + SCHEMA + ".rounds").query(Long.class).single())
        .isEqualTo(41_250L);
    assertThat(
            jdbc.sql(
                    "SELECT to_char(asked_at AT TIME ZONE 'UTC', 'HH24:MI:SS') FROM "
                        + SCHEMA
                        + ".round_answers ORDER BY position")
                .query(String.class)
                .list())
        .containsExactly("10:00:00", "10:00:10");
  }
}
