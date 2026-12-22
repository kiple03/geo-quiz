package io.github.kiple03.geoquiz.ratelimit;

import java.time.Duration;

/**
 * A request refused by a rate limit (ADR 0015). Answered with 429 and {@code Retry-After} by {@code
 * ApiExceptionHandler}, or by {@code RequestLimitFilter} for the limit it keeps.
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

  /** The answer's text for the player, the same for every limit; only the wait differs. */
  public String playerMessage() {
    return "Too many requests. Wait " + waitInWords(retryAfterSeconds()) + ", then try again.";
  }

  /** "30 seconds" under a minute, else whole minutes rounded up: "3 minutes". */
  public static String waitInWords(long seconds) {
    if (seconds < 60) return seconds == 1 ? "1 second" : seconds + " seconds";
    long minutes = (seconds + 59) / 60;
    return minutes == 1 ? "1 minute" : minutes + " minutes";
  }
}
