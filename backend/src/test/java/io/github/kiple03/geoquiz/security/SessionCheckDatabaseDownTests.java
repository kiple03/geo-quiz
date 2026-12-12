package io.github.kiple03.geoquiz.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.account.AccountService;
import io.github.kiple03.geoquiz.account.AccountUser;
import io.github.kiple03.geoquiz.account.User;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

/**
 * Where the session check sits in the security filters (ADR 0016), with the account check failing:
 * logging out still works, and the 503 has the security headers of every other answer.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class SessionCheckDatabaseDownTests {

  @Autowired private MockMvcTester mvc;
  @MockitoBean private AccountService accounts;

  private final AccountUser ann = AccountUser.of(new User(7L, "Ann", "x", Instant.now(), null, 0));
  private final Authentication login =
      UsernamePasswordAuthenticationToken.authenticated(ann, null, List.of());

  @BeforeEach
  void databaseDown() {
    when(accounts.exists(any())).thenThrow(new CannotGetJdbcConnectionException("db down"));
  }

  @Test
  void loggingOutDoesNotCheckTheAccount() {
    assertThat(mvc.post().uri("/api/auth/logout").with(authentication(login)).with(csrf()))
        .hasStatus(204);
  }

  @Test
  void theAnswerHasTheSecurityHeaders() {
    assertThat(mvc.get().uri("/api/rounds/mine").with(authentication(login)))
        .hasStatus(503)
        .hasHeader("X-Content-Type-Options", "nosniff")
        .containsHeader("Cache-Control");
  }
}
