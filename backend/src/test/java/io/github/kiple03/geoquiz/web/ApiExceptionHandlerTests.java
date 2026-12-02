package io.github.kiple03.geoquiz.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.InternalAuthenticationServiceException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Errors are answered by cause: a failed login is the player's (401), a database outage is
 * temporary (503), anything else is a bug (500). No application context: a controller that throws,
 * with the real handler.
 */
class ApiExceptionHandlerTests {

  @RestController
  static class ThrowingController {
    RuntimeException toThrow;

    @PostMapping("/login")
    void login() {
      throw toThrow;
    }
  }

  static Stream<Arguments> errors() {
    return Stream.of(
        // A failed login: the player's mistake.
        Arguments.of(new BadCredentialsException("x"), HttpStatus.UNAUTHORIZED),
        Arguments.of(new UsernameNotFoundException("x"), HttpStatus.UNAUTHORIZED),
        // What DaoAuthenticationProvider throws when loading the user fails: by its cause.
        Arguments.of(
            new InternalAuthenticationServiceException(
                "x", new CannotGetJdbcConnectionException("db down")),
            HttpStatus.SERVICE_UNAVAILABLE),
        Arguments.of(
            new InternalAuthenticationServiceException("x", new NullPointerException("bug")),
            HttpStatus.INTERNAL_SERVER_ERROR),
        // Outside login, e.g. registering while the database is down.
        Arguments.of(
            new CannotGetJdbcConnectionException("db down"), HttpStatus.SERVICE_UNAVAILABLE),
        Arguments.of(new QueryTimeoutException("slow"), HttpStatus.SERVICE_UNAVAILABLE),
        Arguments.of(new IllegalStateException("bug"), HttpStatus.INTERNAL_SERVER_ERROR));
  }

  @ParameterizedTest
  @MethodSource("errors")
  void errorsAreProblemDetailsWithTheirStatus(RuntimeException error, HttpStatus expected) {
    ThrowingController controller = new ThrowingController();
    controller.toThrow = error;
    MockMvcTester mvc =
        MockMvcTester.of(
            List.of(controller),
            builder -> builder.setControllerAdvice(new ApiExceptionHandler()).build());

    assertThat(mvc.post().uri("/login"))
        .hasStatus(expected)
        .hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
  }
}
