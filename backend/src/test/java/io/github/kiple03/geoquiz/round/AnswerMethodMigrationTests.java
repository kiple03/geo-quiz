package io.github.kiple03.geoquiz.round;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import java.util.List;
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
 * Migration V7 (ADR 0022) gives rounds saved before it today's method. Runs the migrations into a
 * schema of its own, up to V6, adds rounds, then runs V7. Same context as RoundApiTests, so it
 * shares its database container.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class AnswerMethodMigrationTests {

  private static final String SCHEMA = "answer_method_migration";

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
  void existingRoundsGetTodaysMethod() {
    flyway("6").migrate();
    long user =
        jdbc.sql(
                "INSERT INTO "
                    + SCHEMA
                    + ".users (username, password_hash) VALUES ('migrated', 'x') RETURNING id")
            .query(Long.class)
            .single();
    for (String mode : List.of("map-click", "capital", "flag-pick")) {
      jdbc.sql(
              "INSERT INTO "
                  + SCHEMA
                  + """
                  .rounds (user_id, client_round_id, mode_id, regions, score, total,
                           started_at, finished_at)
                  VALUES (:user, gen_random_uuid(), :mode, '{}', 1, 1, now(), now())
                  """)
          .param("user", user)
          .param("mode", mode)
          .update();
    }

    flyway("latest").migrate();

    assertThat(
            jdbc.sql(
                    "SELECT mode_id || ' ' || answer_method FROM "
                        + SCHEMA
                        + ".rounds ORDER BY mode_id")
                .query(String.class)
                .list())
        .containsExactly("capital pick", "flag-pick pick", "map-click click");
  }
}
