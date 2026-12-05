package io.github.kiple03.geoquiz.ratelimit;

import java.util.function.LongSupplier;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/** Every rate limit of the API (ADR 0015, 0017), configured by {@link RateLimitProperties}. */
@Component
public class RateLimits {

  private final AddressLimit authAddress;
  private final RateLimit loginAccount;
  private final AddressLimit registration;
  private final AddressLimit leaderboards;
  private final RateLimit savingRounds;
  private final AddressLimit resetAddress;
  private final RateLimit resetMail;
  private final RateLimit confirmationMail;
  private final RateLimit confirmationRecipient;
  private final RateLimit passwordChanges;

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
    resetAddress = new AddressLimit(properties.resetAddress(), nanoTime);
    resetMail = new RateLimit(properties.resetMail(), nanoTime);
    confirmationMail = new RateLimit(properties.confirmationMail(), nanoTime);
    confirmationRecipient = new RateLimit(properties.confirmationRecipient(), nanoTime);
    passwordChanges = new RateLimit(properties.passwordChanges(), nanoTime);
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

  /** Password reset requests, by client address. */
  public AddressLimit resetAddress() {
    return resetAddress;
  }

  /** Reset mail, by lower-cased username of the account it is for. Refuses silently. */
  public RateLimit resetMail() {
    return resetMail;
  }

  /** Confirmation mail, by lower-cased username of the account asking. */
  public RateLimit confirmationMail() {
    return confirmationMail;
  }

  /** Confirmation mail, by lower-cased recipient address. */
  public RateLimit confirmationRecipient() {
    return confirmationRecipient;
  }

  /** Password changes on the account screen, by lower-cased username. */
  public RateLimit passwordChanges() {
    return passwordChanges;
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
    resetAddress.clear();
    resetMail.clear();
    confirmationMail.clear();
    confirmationRecipient.clear();
    passwordChanges.clear();
  }
}
