package io.github.kiple03.geoquiz.account;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * The one-time links sent by mail (ADR 0017), in {@code account_tokens}: 32 random bytes, of which
 * only the SHA-256 hash is stored. An account has at most {@link Purpose#maxLive} links of a
 * purpose: a new one replaces the oldest. A token is used up by {@link #use}, in the caller's
 * transaction.
 *
 * <p>Lock order: a transaction that changes both an account and its tokens locks the {@code users}
 * row first ({@link #lockAccount}), then the token rows, so two of them never wait on each other.
 * It finds whose a token is with {@link #ownerOf}, which locks nothing.
 */
@Component
public class AccountTokens {

  public enum Purpose {
    /**
     * Several, so a reset asked for by someone else (usernames are public) doesn't replace the link
     * the owner is about to open.
     */
    RESET_PASSWORD("reset-password", Duration.ofMinutes(30), 3),
    /** One: a new address replaces the one waiting (a unique index holds it to that). */
    CONFIRM_EMAIL("confirm-email", Duration.ofHours(24), 1);

    private final String column;
    private final Duration lifetime;
    private final int maxLive;

    Purpose(String column, Duration lifetime, int maxLive) {
      this.column = column;
      this.lifetime = lifetime;
      this.maxLive = maxLive;
    }

    public Duration lifetime() {
      return lifetime;
    }

    /** How many links of this purpose an account can have at once. */
    public int maxLive() {
      return maxLive;
    }
  }

  /** 32 bytes in base64url without padding. */
  private static final Pattern TOKEN = Pattern.compile("^[A-Za-z0-9_-]{43}$");

  private final SecureRandom random = new SecureRandom();
  private final JdbcClient jdbc;
  private final Clock clock;

  AccountTokens(JdbcClient jdbc, Clock clock) {
    this.jdbc = jdbc;
    this.clock = clock;
  }

  /**
   * Makes a new link for the account. If it has {@link Purpose#maxLive} links of this purpose
   * already, the oldest goes. Call it with the account locked ({@link #lockAccount}), in the same
   * transaction: a change that deletes the account's links (a new password, a new address) then
   * can't commit between the caller's checks and this insert.
   *
   * @param email the address to confirm; null for a reset
   * @return the token, for the mail; it is not stored
   */
  String create(long userId, Purpose purpose, String email) {
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    Instant now = clock.instant();
    // Keeps the newest maxLive - 1, making room for this one.
    jdbc.sql(
            """
            DELETE FROM account_tokens
            WHERE user_id = :userId AND purpose = :purpose AND id NOT IN (
              SELECT id FROM account_tokens
              WHERE user_id = :userId AND purpose = :purpose
              ORDER BY id DESC LIMIT :keep)
            """)
        .param("userId", userId)
        .param("purpose", purpose.column)
        .param("keep", purpose.maxLive - 1)
        .update();
    jdbc.sql(
            """
            INSERT INTO account_tokens (user_id, purpose, token_hash, email, created_at, expires_at)
            VALUES (:userId, :purpose, :hash, :email, :now, :expires)
            """)
        .param("userId", userId)
        .param("purpose", purpose.column)
        .param("hash", hash(token))
        .param("email", email)
        .param("now", utc(now))
        .param("expires", utc(now.plus(purpose.lifetime)))
        .update();
    return token;
  }

  /**
   * The account whose live token this is, without locking or using it: for locking the account
   * first. Empty for a token that is unknown, expired, of another purpose, or not shaped like one.
   */
  Optional<Long> ownerOf(String token, Purpose purpose) {
    if (token == null || !TOKEN.matcher(token).matches()) return Optional.empty();
    return jdbc.sql(
            """
            SELECT user_id FROM account_tokens
            WHERE token_hash = :hash AND purpose = :purpose AND expires_at > :now
            """)
        .param("hash", hash(token))
        .param("purpose", purpose.column)
        .param("now", utc(clock.instant()))
        .query(Long.class)
        .optional();
  }

  /** The account row, locked until the transaction ends. */
  record LockedAccount(String username, String email, int passwordVersion) {}

  /** Locks the account row until the transaction ends; empty if the account is gone. */
  Optional<LockedAccount> lockAccount(long userId) {
    return jdbc.sql("SELECT username, email, password_version FROM users WHERE id = :id FOR UPDATE")
        .param("id", userId)
        .query((rows, n) ->
            new LockedAccount(
                rows.getString("username"),
                rows.getString("email"),
                rows.getInt("password_version")))
        .optional();
  }

  /** What a used token was for. {@code email}: the address to confirm, null for a reset. */
  public record Used(long userId, String email) {}

  /**
   * Uses up the token if it is live and of this purpose: deletes it and says whose it was. Empty
   * for a token that is unknown, expired, used, of another purpose, or not even shaped like one.
   * Two requests with one token can't both get it: the second finds no row. Call it with the
   * account locked ({@link #lockAccount}).
   */
  Optional<Used> use(String token, Purpose purpose) {
    if (token == null || !TOKEN.matcher(token).matches()) return Optional.empty();
    return jdbc.sql(
            """
            DELETE FROM account_tokens
            WHERE token_hash = :hash AND purpose = :purpose AND expires_at > :now
            RETURNING user_id, email
            """)
        .param("hash", hash(token))
        .param("purpose", purpose.column)
        .param("now", utc(clock.instant()))
        .query((rows, n) -> new Used(rows.getLong("user_id"), rows.getString("email")))
        .optional();
  }

  /** Makes the account's links of this purpose unusable. */
  void delete(long userId, Purpose purpose) {
    jdbc.sql("DELETE FROM account_tokens WHERE user_id = :userId AND purpose = :purpose")
        .param("userId", userId)
        .param("purpose", purpose.column)
        .update();
  }

  /** The address waiting for confirmation, if its link is still live. */
  Optional<String> pendingEmail(long userId) {
    return jdbc.sql(
            """
            SELECT email FROM account_tokens
            WHERE user_id = :userId AND purpose = :purpose AND expires_at > :now
            """)
        .param("userId", userId)
        .param("purpose", Purpose.CONFIRM_EMAIL.column)
        .param("now", utc(clock.instant()))
        .query(String.class)
        .optional();
  }

  /** Deletes every expired link, with any address it was to confirm. */
  int deleteExpired() {
    return jdbc.sql("DELETE FROM account_tokens WHERE expires_at <= :now")
        .param("now", utc(clock.instant()))
        .update();
  }

  private static byte[] hash(String token) {
    try {
      return MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.US_ASCII));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException("Every Java has SHA-256", e);
    }
  }

  private static OffsetDateTime utc(Instant instant) {
    return instant.atOffset(ZoneOffset.UTC);
  }
}
