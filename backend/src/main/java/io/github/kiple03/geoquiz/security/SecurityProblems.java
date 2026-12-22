package io.github.kiple03.geoquiz.security;

import io.github.kiple03.geoquiz.ratelimit.TooManyRequestsException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * The 401 and 403 answers of the security filters, as problem details like every other API error
 * ({@code ApiExceptionHandler}). Never a redirect to a login page.
 */
@Component
class SecurityProblems {

  private final JsonMapper jsonMapper;

  SecurityProblems(JsonMapper jsonMapper) {
    this.jsonMapper = jsonMapper;
  }

  void notLoggedIn(
      HttpServletRequest request, HttpServletResponse response, AuthenticationException e)
      throws IOException {
    write(request, response, HttpStatus.UNAUTHORIZED, "Log in first.");
  }

  void accessDenied(
      HttpServletRequest request, HttpServletResponse response, AccessDeniedException e)
      throws IOException {
    String detail =
        e instanceof CsrfException
            ? "Missing or outdated security token. Reload the page and try again."
            : "Not allowed.";
    write(request, response, HttpStatus.FORBIDDEN, detail);
  }

  /** Like {@code ApiExceptionHandler}'s answer when the database is unavailable. */
  void unavailable(HttpServletRequest request, HttpServletResponse response) throws IOException {
    write(
        request,
        response,
        HttpStatus.SERVICE_UNAVAILABLE,
        "The server is not available right now. Try again later.");
  }

  /** Like {@code ApiExceptionHandler}'s answer to a request over a rate limit. */
  void tooManyRequests(
      HttpServletRequest request, HttpServletResponse response, TooManyRequestsException e)
      throws IOException {
    response.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(e.retryAfterSeconds()));
    write(request, response, HttpStatus.TOO_MANY_REQUESTS, e.playerMessage());
  }

  /** Like {@code ApiExceptionHandler}'s answer to any other error: a bug. */
  void serverError(HttpServletRequest request, HttpServletResponse response) throws IOException {
    write(
        request, response, HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong on the server.");
  }

  private void write(
      HttpServletRequest request, HttpServletResponse response, HttpStatus status, String detail)
      throws IOException {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
    problem.setInstance(URI.create(request.getRequestURI()));
    response.setStatus(status.value());
    response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
    jsonMapper.writeValue(response.getOutputStream(), problem);
  }
}
