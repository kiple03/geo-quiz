package io.github.kiple03.geoquiz;

import io.github.kiple03.geoquiz.account.BackgroundWork;
import io.github.kiple03.geoquiz.mail.RecordingMailer;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * A real PostgreSQL for tests, in Docker (ADR 0010: no H2). Import it in every test that loads the
 * application: {@code @Import(TestcontainersConfiguration.class)}. Flyway migrates it on startup.
 * Each distinct test context gets its own container, kept until the test run ends.
 *
 * <p>Mail is recorded, not sent (ADR 0017): tests read it from the {@link RecordingMailer} bean.
 * {@code SmtpMailerTests} sends real mail, to a Mailpit container.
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

  @Bean
  @Primary
  RecordingMailer recordingMailer() {
    return new RecordingMailer();
  }

  /** Runs the work at once, so a test sees what it did as soon as the request has answered. */
  @Bean
  @Primary
  BackgroundWork immediateWork() {
    return new BackgroundWork() {
      @Override
      public void run(Runnable work) {
        work.run();
      }
    };
  }
}
