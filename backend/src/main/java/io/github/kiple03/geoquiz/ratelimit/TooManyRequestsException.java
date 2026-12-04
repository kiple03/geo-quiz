package io.github.kiple03.geoquiz.ratelimit;

import java.time.Duration;

/**
 * A request refused by a rate limit (ADR 0015). Answered with 429 and {@code Retry-After} by {@code
 * ApiExceptionHandler}.
 */
public class TooManyRequestsException extends RuntimeException {

  private final Duration retryAfter;

  public TooManyRequestsException(Duration retryAfter) {
    super("Rate limit reached; retry after " + retryAfter);
    this.retryAfter = retryAfter;
  }

  /** The wait until a request can succeed again, in whole seconds rounded up: at least 1. */
  public long retryAfterSeconds() {
    long seconds = retryAfter.toSeconds();
    if (retryAfter.toNanosPart() > 0) seconds++;
    return Math.max(1, seconds);
  }
}
