package io.github.kiple03.geoquiz.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.transaction.CannotCreateTransactionException;
import tools.jackson.databind.json.JsonMapper;

/** The database going away while the filters read or write a session (ADR 0033). */
class DatabaseDownFilterTests {

  private final DatabaseDownFilter filter =
      new DatabaseDownFilter(new SecurityProblems(JsonMapper.builder().build()));
  private final MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/session");
  private final MockHttpServletResponse response = new MockHttpServletResponse();

  private void run(Exception failure) throws Exception {
    FilterChain chain =
        (req, res) -> {
          res.getWriter().write("half an ans");
          ((HttpServletResponse) res).addHeader("Set-Cookie", "JSESSIONID=never-saved");
          if (failure instanceof ServletException e) throw e;
          throw (RuntimeException) failure;
        };
    filter.doFilter(request, response, chain);
  }

  @Test
  void isA503() throws Exception {
    run(new CannotCreateTransactionException("no connection"));

    assertThat(response.getStatus()).isEqualTo(503);
    assertThat(response.getContentType()).isEqualTo("application/problem+json");
    assertThat(response.getContentAsString()).startsWith("{").doesNotContain("half an ans");
    assertThat(response.getHeader("Set-Cookie")).isNull();
    assertThat(response.getHeader("X-Content-Type-Options")).isEqualTo("nosniff");
  }

  @Test
  void isA503WhenWrapped() throws Exception {
    run(new ServletException(new CannotGetJdbcConnectionException("db down")));

    assertThat(response.getStatus()).isEqualTo(503);
  }

  @Test
  void otherErrorsGoOn() {
    assertThatThrownBy(() -> run(new IllegalStateException("a bug")))
        .isInstanceOf(IllegalStateException.class);
  }
}
