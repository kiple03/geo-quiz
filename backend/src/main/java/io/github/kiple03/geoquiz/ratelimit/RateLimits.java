package io.github.kiple03.geoquiz.ratelimit;

import java.util.function.LongSupplier;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/** Every rate limit of the API (ADR 0015), configured by {@link RateLimitProperties}. */
@Component
public class RateLimits {

  private final AddressLimit authAddress;
  private final RateLimit loginAccount;
  private final AddressLimit registration;
  private final AddressLimit leaderboards;
  private final RateLimit savingRounds;

  @Autowired
  RateLimits(RateLimitProperties properties) {
    this(properties, System::nanoTime);
  }

  RateLimits(RateLimitProperties properties, LongSupplier nanoTime) {
    authAddress = new AddressLimit(properties.authAddress(), nanoTime);
    loginAccount = new RateLimit(properties.loginAccount(), nanoTime);
    registration = new AddressLimit(properties.registration(), nanoTime);
    leaderboards = new AddressLimit(properties.leaderboards(), nanoTime);
    savingRounds = new RateLimit(properties.savingRounds(), nanoTime);
  }

  /** Every login and registration attempt, by client address. */
  public AddressLimit authAddress() {
    return authAddress;
  }

  /** Failed login attempts, by lower-cased username (known or not). */
  public RateLimit loginAccount() {
    return loginAccount;
  }

  /** Accounts created, by client address. */
  public AddressLimit registration() {
    return registration;
  }

  /** Leaderboard requests, by client address. */
  public AddressLimit leaderboards() {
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
    authAddress.clear();
    loginAccount.clear();
    registration.clear();
    leaderboards.clear();
    savingRounds.clear();
  }
}
