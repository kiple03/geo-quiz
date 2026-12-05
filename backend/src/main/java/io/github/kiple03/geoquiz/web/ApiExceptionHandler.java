package io.github.kiple03.geoquiz.web;

import io.github.kiple03.geoquiz.account.AccountGoneException;
import io.github.kiple03.geoquiz.account.EmailTakenException;
import io.github.kiple03.geoquiz.account.UsernameTakenException;
import io.github.kiple03.geoquiz.ratelimit.TooManyRequestsException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.beans.TypeMismatchException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationServiceException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Every API error is an RFC 9457 problem detail ({@code application/problem+json}): Spring MVC's
 * own errors (e.g. malformed JSON) through the base class, and ours below. Invalid fields are
 * listed under {@code errors}, by field name, so a form can show each next to its input.
 */
@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

  @Override
  protected ResponseEntity<Object> handleMethodArgumentNotValid(
      MethodArgumentNotValidException e,
      HttpHeaders headers,
      HttpStatusCode status,
      WebRequest request) {
    Map<String, String> errors = new LinkedHashMap<>();
    for (FieldError error : e.getBindingResult().getFieldErrors()) {
      errors.putIfAbsent(error.getField(), error.getDefaultMessage());
    }
    ProblemDetail problem = e.getBody();
    problem.setDetail("Some fields are invalid.");
    problem.setProperty("errors", errors);
    return handleExceptionInternal(e, problem, headers, status, request);
  }

  /**
   * A query parameter or path variable that isn't of its type (e.g. {@code ?before=} that isn't a
   * UUID): listed under {@code errors} like an invalid body field.
   */
  @Override
  protected ResponseEntity<Object> handleTypeMismatch(
      TypeMismatchException e, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, "Some fields are invalid.");
    if (e.getPropertyName() != null) {
      problem.setProperty("errors", Map.of(e.getPropertyName(), "is invalid"));
    }
    return handleExceptionInternal(e, problem, headers, status, request);
  }

  /** The account was deleted while the request ran (ADR 0016): as if never logged in. */
  @ExceptionHandler
  ProblemDetail accountGone(AccountGoneException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, "Log in first.");
  }

  @ExceptionHandler
  ProblemDetail usernameTaken(UsernameTakenException e) {
    ProblemDetail problem =
        ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "That username is taken.");
    problem.setProperty("errors", Map.of("username", "is taken"));
    return problem;
  }

  /** Confirming an address another account has (ADR 0017). */
  @ExceptionHandler
  ProblemDetail emailTaken(EmailTakenException e) {
    ProblemDetail problem =
        ProblemDetail.forStatusAndDetail(
            HttpStatus.CONFLICT, "That email address is already on another account.");
    problem.setProperty("errors", Map.of("email", "is on another account"));
    return problem;
  }

  /**
   * Fields the server checks itself, e.g. a round it won't save (ADR 0012) or an unknown
   * leaderboard (ADR 0014); same shape as a Bean Validation failure.
   */
  @ExceptionHandler
  ProblemDetail invalidFields(InvalidFieldsException e) {
    ProblemDetail problem =
        ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Some fields are invalid.");
    problem.setProperty("errors", e.errors());
    return problem;
  }

  /**
   * A request refused by a rate limit (ADR 0015): 429 with {@code Retry-After} in seconds, and the
   * wait in words for the player. The words are the same for every limit; only the wait differs.
   */
  @ExceptionHandler
  ResponseEntity<ProblemDetail> tooManyRequests(TooManyRequestsException e) {
    long seconds = e.retryAfterSeconds();
    ProblemDetail problem =
        ProblemDetail.forStatusAndDetail(
            HttpStatus.TOO_MANY_REQUESTS,
            "Too many requests. Wait " + waitInWords(seconds) + ", then try again.");
    return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
        .header(HttpHeaders.RETRY_AFTER, Long.toString(seconds))
        .body(problem);
  }

  /** "30 seconds" under a minute, else whole minutes rounded up: "3 minutes". */
  static String waitInWords(long seconds) {
    if (seconds < 60) return seconds == 1 ? "1 second" : seconds + " seconds";
    long minutes = (seconds + 59) / 60;
    return minutes == 1 ? "1 minute" : minutes + " minutes";
  }

  /**
   * A failed login: wrong password or unknown username, with the same answer for both. Errors that
   * are not about the credentials are handled below.
   */
  @ExceptionHandler
  ProblemDetail loginFailed(AuthenticationException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, "Wrong username or password.");
  }

  /**
   * Login could not check the credentials. Spring Security wraps whatever went wrong (e.g. the
   * database is down) in an {@link AuthenticationServiceException}: a server error, not a wrong
   * password, answered like the same error outside login.
   */
  @ExceptionHandler
  ProblemDetail loginBroke(AuthenticationServiceException e) {
    return serverError(e.getCause() != null ? e.getCause() : e);
  }

  /**
   * Any other error, e.g. registering while the database is down. Still a problem detail, so
   * clients only handle one error format.
   */
  @ExceptionHandler
  ProblemDetail unexpected(Exception e) {
    return serverError(e);
  }

  /**
   * 503 when the database is unreachable or failed in a way worth retrying (try again later), 500
   * for anything else (a bug); always logged.
   */
  private ProblemDetail serverError(Throwable e) {
    if (DatabaseErrors.isUnavailable(e)) {
      logger.error("Database unavailable", e);
      return ProblemDetail.forStatusAndDetail(
          HttpStatus.SERVICE_UNAVAILABLE,
          "The server is not available right now. Try again later.");
    }
    logger.error("Unexpected error", e);
    return ProblemDetail.forStatusAndDetail(
        HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong on the server.");
  }
}
