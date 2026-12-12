package io.github.kiple03.geoquiz.mail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.testcontainers.containers.GenericContainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Real SMTP (ADR 0017): {@link SmtpMailer} sends to a Mailpit container, and the test reads the
 * mail back through Mailpit's API. Every other test records mail instead ({@link RecordingMailer}).
 */
class SmtpMailerTests {

  /** Keep in step with the image in compose.yaml. */
  static final String MAILPIT_IMAGE = "axllent/mailpit:v1.34.1";

  private static final GenericContainer<?> MAILPIT =
      new GenericContainer<>(MAILPIT_IMAGE).withExposedPorts(1025, 8025);
  private static final JsonMapper JSON = JsonMapper.builder().build();
  private static final MailProperties PROPERTIES =
      new MailProperties("Paper Globe <no-reply@example.org>", "https://example.org");

  @BeforeAll
  static void start() {
    MAILPIT.start();
  }

  @AfterAll
  static void stop() {
    MAILPIT.stop();
  }

  private static JavaMailSenderImpl sender(int port) {
    JavaMailSenderImpl sender = new JavaMailSenderImpl();
    sender.setHost(MAILPIT.getHost());
    sender.setPort(port);
    sender.getJavaMailProperties().put("mail.smtp.connectiontimeout", "2000");
    sender.getJavaMailProperties().put("mail.smtp.timeout", "2000");
    return sender;
  }

  private static JsonNode api(String path) throws IOException, InterruptedException {
    URI uri = URI.create("http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025) + path);
    try (HttpClient http = HttpClient.newHttpClient()) {
      return JSON.readTree(
          http.send(HttpRequest.newBuilder(uri).GET().build(), BodyHandlers.ofString()).body());
    }
  }

  /** Mailpit's newest message to this address, waiting up to 10 seconds for it. */
  private static JsonNode received(String to) throws Exception {
    Instant deadline = Instant.now().plus(Duration.ofSeconds(10));
    while (Instant.now().isBefore(deadline)) {
      for (JsonNode message : api("/api/v1/messages").get("messages")) {
        if (message.get("To").get(0).get("Address").asString().equals(to)) {
          return api("/api/v1/message/" + message.get("ID").asString());
        }
      }
      Thread.sleep(100);
    }
    throw new AssertionError("No mail to " + to);
  }

  @Test
  void sendsAPlainTextMail() throws Exception {
    SmtpMailer mailer = new SmtpMailer(sender(MAILPIT.getMappedPort(1025)), PROPERTIES);
    String text =
        "Hi Ann,\n\nOpen https://example.org/reset-password#token=abc within 30 minutes.\n";

    mailer.send(new Mail("ann@example.org", "Reset your Paper Globe password", text));

    JsonNode mail = received("ann@example.org");
    assertThat(mail.get("Subject").asString()).isEqualTo("Reset your Paper Globe password");
    assertThat(mail.get("From").get("Address").asString()).isEqualTo("no-reply@example.org");
    assertThat(mail.get("From").get("Name").asString()).isEqualTo("Paper Globe");
    assertThat(mail.get("Text").asString().replace("\r\n", "\n")).isEqualTo(text);
    assertThat(mail.get("HTML").asString()).isEmpty();
    mailer.close();
  }

  @Test
  void aMailServerThatIsDownIsOnlyLogged() throws Exception {
    // Mailpit's web port speaks HTTP, not SMTP: the send fails in the background.
    SmtpMailer mailer = new SmtpMailer(sender(MAILPIT.getMappedPort(8025)), PROPERTIES);

    assertThatCode(() -> mailer.send(new Mail("bob@example.org", "Subject", "Text")))
        .doesNotThrowAnyException();
    assertThatCode(mailer::close).doesNotThrowAnyException();
  }
}
