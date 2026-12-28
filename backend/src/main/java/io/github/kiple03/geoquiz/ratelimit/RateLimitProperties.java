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
    Limit requests,
    Limit authAddress,
    Limit loginAccount,
    Limit registration,
    Limit leaderboards,
    Limit players,
    Limit voyage,
    Limit voyagePictures,
    Limit progress,
    Limit statistics,
    Limit savingRounds,
    Limit resetAddress,
    Limit resetMail,
    Limit resetMailAccount,
    Limit confirmationMail,
    Limit confirmationRecipient,
    Limit passwordChanges,
    Limit passwordChecks) {

  public RateLimitProperties {
    Objects.requireNonNull(requests, "geoquiz.rate-limits.requests is not set");
    Objects.requireNonNull(authAddress, "geoquiz.rate-limits.auth-address is not set");
    Objects.requireNonNull(loginAccount, "geoquiz.rate-limits.login-account is not set");
    Objects.requireNonNull(registration, "geoquiz.rate-limits.registration is not set");
    Objects.requireNonNull(leaderboards, "geoquiz.rate-limits.leaderboards is not set");
    Objects.requireNonNull(players, "geoquiz.rate-limits.players is not set");
    Objects.requireNonNull(voyage, "geoquiz.rate-limits.voyage is not set");
    Objects.requireNonNull(voyagePictures, "geoquiz.rate-limits.voyage-pictures is not set");
    Objects.requireNonNull(progress, "geoquiz.rate-limits.progress is not set");
    Objects.requireNonNull(statistics, "geoquiz.rate-limits.statistics is not set");
    Objects.requireNonNull(savingRounds, "geoquiz.rate-limits.saving-rounds is not set");
    Objects.requireNonNull(resetAddress, "geoquiz.rate-limits.reset-address is not set");
    Objects.requireNonNull(resetMail, "geoquiz.rate-limits.reset-mail is not set");
    Objects.requireNonNull(resetMailAccount, "geoquiz.rate-limits.reset-mail-account is not set");
    Objects.requireNonNull(confirmationMail, "geoquiz.rate-limits.confirmation-mail is not set");
    Objects.requireNonNull(
        confirmationRecipient, "geoquiz.rate-limits.confirmation-recipient is not set");
    Objects.requireNonNull(passwordChanges, "geoquiz.rate-limits.password-changes is not set");
    Objects.requireNonNull(passwordChecks, "geoquiz.rate-limits.password-checks is not set");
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
