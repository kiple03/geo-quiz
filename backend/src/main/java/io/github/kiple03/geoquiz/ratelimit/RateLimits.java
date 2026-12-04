package io.github.kiple03.geoquiz.ratelimit;

import java.util.List;
import java.util.function.LongSupplier;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/** Every rate limit of the API (ADR 0015), configured by {@link RateLimitProperties}. */
@Component
public class RateLimits {

  private final RateLimit loginAddress;
  private final RateLimit loginAccount;
  private final RateLimit registration;
  private final RateLimit leaderboards;
  private final RateLimit savingRounds;

  @Autowired
  RateLimits(RateLimitProperties properties) {
    this(properties, System::nanoTime);
  }

  RateLimits(RateLimitProperties properties, LongSupplier nanoTime) {
    loginAddress = new RateLimit(properties.loginAddress(), nanoTime);
    loginAccount = new RateLimit(properties.loginAccount(), nanoTime);
    registration = new RateLimit(properties.registration(), nanoTime);
    leaderboards = new RateLimit(properties.leaderboards(), nanoTime);
    savingRounds = new RateLimit(properties.savingRounds(), nanoTime);
  }

  /** Every login attempt, by client address. */
  public RateLimit loginAddress() {
    return loginAddress;
  }

  /** Failed login attempts, by lower-cased username (known or not). */
  public RateLimit loginAccount() {
    return loginAccount;
  }

  /** Accounts created, by client address. */
  public RateLimit registration() {
    return registration;
  }

  /** Leaderboard requests, by client address. */
  public RateLimit leaderboards() {
    return leaderboards;
  }

  /** Rounds saved, by lower-cased username. */
  public RateLimit savingRounds() {
    return savingRounds;
  }

  /**
   * Forgets every bucket, as a restart does. For tests: every test request comes from the same
   * address, so a test of the limits starts from full buckets.
   */
  public void reset() {
    List.of(loginAddress, loginAccount, registration, leaderboards, savingRounds)
        .forEach(RateLimit::clear);
  }
}
