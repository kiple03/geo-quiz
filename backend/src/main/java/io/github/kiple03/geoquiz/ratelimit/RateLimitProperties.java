package io.github.kiple03.geoquiz.ratelimit;

import java.time.Duration;
import java.util.Objects;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * The rate limits (ADR 0015, 0017), from {@code geoquiz.rate-limits.*} in application.properties.
 * Each is a token bucket: {@code capacity} requests at once, refilled evenly over {@code period}.
 */
@ConfigurationProperties("geoquiz.rate-limits")
public record RateLimitProperties(
    Limit authAddress,
    Limit loginAccount,
    Limit registration,
    Limit leaderboards,
    Limit savingRounds,
    Limit resetAddress,
    Limit mailAccount,
    Limit mailRecipient) {

  public RateLimitProperties {
    Objects.requireNonNull(authAddress, "geoquiz.rate-limits.auth-address is not set");
    Objects.requireNonNull(loginAccount, "geoquiz.rate-limits.login-account is not set");
    Objects.requireNonNull(registration, "geoquiz.rate-limits.registration is not set");
    Objects.requireNonNull(leaderboards, "geoquiz.rate-limits.leaderboards is not set");
    Objects.requireNonNull(savingRounds, "geoquiz.rate-limits.saving-rounds is not set");
    Objects.requireNonNull(resetAddress, "geoquiz.rate-limits.reset-address is not set");
    Objects.requireNonNull(mailAccount, "geoquiz.rate-limits.mail-account is not set");
    Objects.requireNonNull(mailRecipient, "geoquiz.rate-limits.mail-recipient is not set");
  }

  public record Limit(int capacity, Duration period) {
    public Limit {
      if (capacity < 1) {
        throw new IllegalArgumentException("A rate limit's capacity must be at least 1");
      }
      if (period == null || period.isNegative() || period.isZero()) {
        throw new IllegalArgumentException("A rate limit's period must be positive");
      }
    }
  }
}
