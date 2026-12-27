package io.github.kiple03.geoquiz.ratelimit;

import java.util.function.LongSupplier;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/** Every rate limit of the API (ADR 0015, 0017), configured by {@link RateLimitProperties}. */
@Component
public class RateLimits {

  private final AddressLimit requests;
  private final AddressLimit authAddress;
  private final RateLimit loginAccount;
  private final AddressLimit registration;
  private final AddressLimit leaderboards;
  private final AddressLimit players;
  private final AddressLimit voyage;
  private final AddressLimit voyagePictures;
  private final RateLimit progress;
  private final RateLimit statistics;
  private final RateLimit savingRounds;
  private final AddressLimit resetAddress;
  private final RateLimit resetMail;
  private final RateLimit resetMailAccount;
  private final RateLimit confirmationMail;
  private final RateLimit confirmationRecipient;
  private final RateLimit passwordChanges;
  private final RateLimit passwordChecks;

  @Autowired
  RateLimits(RateLimitProperties properties) {
    this(properties, System::nanoTime);
  }

  RateLimits(RateLimitProperties properties, LongSupplier nanoTime) {
    requests = new AddressLimit(properties.requests(), nanoTime);
    authAddress = new AddressLimit(properties.authAddress(), nanoTime);
    loginAccount = new RateLimit(properties.loginAccount(), nanoTime);
    registration = new AddressLimit(properties.registration(), nanoTime);
    leaderboards = new AddressLimit(properties.leaderboards(), nanoTime);
    players = new AddressLimit(properties.players(), nanoTime);
    voyage = new AddressLimit(properties.voyage(), nanoTime);
    voyagePictures = new AddressLimit(properties.voyagePictures(), nanoTime);
    progress = new RateLimit(properties.progress(), nanoTime);
    statistics = new RateLimit(properties.statistics(), nanoTime);
    savingRounds = new RateLimit(properties.savingRounds(), nanoTime);
    resetAddress = new AddressLimit(properties.resetAddress(), nanoTime);
    resetMail = new RateLimit(properties.resetMail(), nanoTime);
    resetMailAccount = new RateLimit(properties.resetMailAccount(), nanoTime);
    confirmationMail = new RateLimit(properties.confirmationMail(), nanoTime);
    confirmationRecipient = new RateLimit(properties.confirmationRecipient(), nanoTime);
    passwordChanges = new RateLimit(properties.passwordChanges(), nanoTime);
    passwordChecks = new RateLimit(properties.passwordChecks(), nanoTime);
  }

  /** Every API request but the health checks, by client address (ADR 0053). */
  public AddressLimit requests() {
    return requests;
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

  /** Players' pages (ADR 0060), by client address. */
  public AddressLimit players() {
    return players;
  }

  /** The Daily voyage and its rounds (ADR 0068), by client address. */
  public AddressLimit voyage() {
    return voyage;
  }

  /**
   * The voyage's pictures, by client address, in place of {@link #requests()}: a journal has many,
   * which must not use up what everything else needs.
   */
  public AddressLimit voyagePictures() {
    return voyagePictures;
  }

  /** Reading one's own globe (ADR 0057), by lower-cased username. */
  public RateLimit progress() {
    return progress;
  }

  /** The owner's statistics (ADR 0071), by lower-cased username. */
  public RateLimit statistics() {
    return statistics;
  }

  /** Rounds saved, by lower-cased username. */
  public RateLimit savingRounds() {
    return savingRounds;
  }

  /** Password reset requests, by client address. */
  public AddressLimit resetAddress() {
    return resetAddress;
  }

  /**
   * Reset mail, by requester and account: the client's host (as {@link ClientAddress#host()}), a
   * space, and the lower-cased username. Refuses silently.
   */
  public RateLimit resetMail() {
    return resetMail;
  }

  /** Reset mail, by lower-cased username of the account it is for, from all requesters. Silent. */
  public RateLimit resetMailAccount() {
    return resetMailAccount;
  }

  /** Confirmation mail, by lower-cased username of the account asking. */
  public RateLimit confirmationMail() {
    return confirmationMail;
  }

  /** Confirmation mail, by lower-cased recipient address, from all accounts. Refuses silently. */
  public RateLimit confirmationRecipient() {
    return confirmationRecipient;
  }

  /** Password changes on the account screen, by lower-cased username. */
  public RateLimit passwordChanges() {
    return passwordChanges;
  }

  /**
   * Every check of the player's password on the account screen, right or wrong, by lower-cased
   * username: each costs a hash. Not given back.
   */
  public RateLimit passwordChecks() {
    return passwordChecks;
  }

  /**
   * Forgets every bucket, as a restart does. For tests: every test request comes from the same
   * address, so a test of the limits starts from full buckets.
   */
  public void reset() {
    requests.clear();
    authAddress.clear();
    loginAccount.clear();
    registration.clear();
    leaderboards.clear();
    players.clear();
    voyage.clear();
    voyagePictures.clear();
    progress.clear();
    statistics.clear();
    savingRounds.clear();
    resetAddress.clear();
    resetMail.clear();
    resetMailAccount.clear();
    confirmationMail.clear();
    confirmationRecipient.clear();
    passwordChanges.clear();
    passwordChecks.clear();
  }
}
