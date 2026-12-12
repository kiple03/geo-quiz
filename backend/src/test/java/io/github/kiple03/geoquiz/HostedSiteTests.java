package io.github.kiple03.geoquiz;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.mail.MailProperties;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;
import org.springframework.test.context.ActiveProfiles;

/**
 * The hosted site's settings (application-prod.properties, ADR 0033), with this test as the proxy:
 * it connects from 127.0.0.1 and writes the X-Forwarded-* headers.
 */
@SpringBootTest(
    webEnvironment = WebEnvironment.RANDOM_PORT,
    properties = {
      "DB_HOST=unused",
      "DB_PASSWORD=unused",
      "SITE_DOMAIN=example.org",
      "MAIL_HOST=smtp.example.org",
      "MAIL_PORT=587",
      "MAIL_USERNAME=unused",
      "MAIL_PASSWORD=unused",
      "geoquiz.rate-limits.leaderboards.capacity=2"
    })
@ActiveProfiles("prod")
@Import(TestcontainersConfiguration.class)
class HostedSiteTests {

  private static final String BOARD = "/api/leaderboards/map-click?method=click&territories=false";

  @LocalServerPort private int port;
  @Autowired private RateLimits limits;
  @Autowired private MailProperties mail;
  @Autowired private Environment environment;

  private final HttpClient http = HttpClient.newHttpClient();

  @BeforeEach
  void fullBuckets() {
    limits.reset();
  }

  private HttpResponse<String> send(HttpRequest.Builder request)
      throws IOException, InterruptedException {
    return http.send(request.header("X-Forwarded-Proto", "https").build(), BodyHandlers.ofString());
  }

  private HttpRequest.Builder to(String path) {
    return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
  }

  private int boardFor(String forwardedFor) throws Exception {
    return send(to(BOARD).header("X-Forwarded-For", forwardedFor)).statusCode();
  }

  @Test
  void playersBehindTheProxyHaveTheirOwnLimits() throws Exception {
    assertThat(boardFor("203.0.113.5")).isEqualTo(200);
    assertThat(boardFor("203.0.113.5")).isEqualTo(200);
    assertThat(boardFor("203.0.113.5")).isEqualTo(429);

    assertThat(boardFor("203.0.113.6")).isEqualTo(200);
    assertThat(boardFor("2001:db8::1")).isEqualTo(200);
  }

  /** The proxy's address for the player is the last one; anything before it, they wrote. */
  @Test
  void aForgedAddressDoesNotGetAFreshLimit() throws Exception {
    assertThat(boardFor("198.51.100.1, 203.0.113.5")).isEqualTo(200);
    assertThat(boardFor("198.51.100.2, 203.0.113.5")).isEqualTo(200);
    assertThat(boardFor("198.51.100.3, 203.0.113.5")).isEqualTo(429);
  }

  @Test
  void cookiesAreSecure() throws Exception {
    HttpResponse<String> session = send(to("/api/session"));
    String csrf = cookie(session, "XSRF-TOKEN");
    assertThat(csrf).contains("Secure");
    String token = csrf.substring(csrf.indexOf('=') + 1, csrf.indexOf(';'));

    HttpResponse<String> registered =
        send(
            to("/api/auth/register")
                .header("Content-Type", "application/json")
                .header("Cookie", "XSRF-TOKEN=" + token)
                .header("X-XSRF-TOKEN", token)
                .POST(
                    BodyPublishers.ofString(
                        "{\"username\":\"hosted\",\"password\":\"correct horse\"}")));

    assertThat(registered.statusCode()).isEqualTo(201);
    assertThat(cookie(registered, "JSESSIONID"))
        .contains("Secure")
        .contains("HttpOnly")
        .contains("SameSite=Lax");
  }

  private static String cookie(HttpResponse<String> response, String name) {
    return response.headers().allValues("Set-Cookie").stream()
        .filter(header -> header.startsWith(name + "="))
        .findFirst()
        .orElseThrow();
  }

  @Test
  void mailNeedsTlsAndLinksToTheSite() {
    assertThat(mail.link("/login")).isEqualTo("https://example.org/login");
    assertThat(mail.from()).isEqualTo("Paper Globe <no-reply@example.org>");
    assertThat(
            environment.getProperty(
                "spring.mail.properties.mail.smtp.starttls.required", Boolean.class))
        .isTrue();
  }

  /** PostgreSQL's detail lines quote whole rows: email addresses and password hashes. */
  @Test
  void databaseErrorsDoNotQuoteRows() {
    assertThat(environment.getProperty("spring.datasource.url"))
        .isEqualTo("jdbc:postgresql://unused:5432/geoquiz?logServerErrorDetail=false");
  }
}
