package io.github.kiple03.geoquiz.account;

import io.github.kiple03.geoquiz.account.AccountTokens.Purpose;
import java.time.Instant;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsPasswordService;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;

/**
 * Player accounts (ADR 0011): registration, deletion (ADR 0016), new passwords (ADR 0017), and the
 * lookups Spring Security uses to log in and to check that a session is still valid.
 *
 * <p>As a {@link UserDetailsPasswordService}, it also stores re-hashed passwords: when the password
 * encoder's default changes (e.g. bcrypt to Argon2), each user's hash is upgraded on their next
 * successful login.
 */
@Service
public class AccountService implements UserDetailsService, UserDetailsPasswordService {

  private static final Logger log = LoggerFactory.getLogger(AccountService.class);

  private final UserRepository users;
  private final PasswordEncoder passwordEncoder;
  private final AccountTokens tokens;
  private final JdbcClient jdbc;
  private final TransactionOperations transactions;

  public AccountService(
      UserRepository users,
      PasswordEncoder passwordEncoder,
      AccountTokens tokens,
      JdbcClient jdbc,
      TransactionOperations transactions) {
    this.users = users;
    this.passwordEncoder = passwordEncoder;
    this.tokens = tokens;
    this.jdbc = jdbc;
    this.transactions = transactions;
  }

  /** Whether an account has this name, ignoring case. */
  public boolean isTaken(String username) {
    return users.findByUsernameIgnoreCase(username).isPresent();
  }

  /**
   * Creates an account. Expects an already validated username and password.
   *
   * @throws UsernameTakenException if the name exists, ignoring case
   */
  public User register(String username, String password) {
    if (users.findByUsernameIgnoreCase(username).isPresent()) {
      throw new UsernameTakenException(username);
    }
    try {
      return users.save(User.create(username, passwordEncoder.encode(password)));
    } catch (DuplicateKeyException e) {
      // Two registrations of the same name at once: the unique index catches the second.
      throw new UsernameTakenException(username);
    }
  }

  /** What {@link #delete} did. */
  public enum Deletion {
    DELETED,
    /** Nothing was deleted. */
    WRONG_PASSWORD,
    /** The account was deleted before, e.g. from another session: nothing left to do. */
    GONE
  }

  /**
   * Deletes the player's account if the password is theirs. Their rounds and answers go with it
   * ({@code ON DELETE CASCADE}), so they are on no leaderboard from the next read.
   *
   * <p>So do its login sessions, in the same transaction: they would end on their next request
   * anyway ({@code SessionAccountFilter}), but until then, or their 7-day timeout, their rows would
   * keep the username of an account that is gone (ADR 0016: nothing is kept).
   */
  public Deletion delete(AccountUser player, String password) {
    Optional<User> stored = users.findById(player.id()).filter(u -> isSameAccount(u, player));
    if (stored.isEmpty()) return Deletion.GONE;
    if (!passwordEncoder.matches(password, stored.get().passwordHash())) {
      return Deletion.WRONG_PASSWORD;
    }
    transactions.executeWithoutResult(status -> {
      users.deleteById(player.id());
      jdbc.sql("DELETE FROM spring_session WHERE principal_name = :name")
          .param("name", player.getUsername())
          .update();
    });
    return Deletion.DELETED;
  }

  /**
   * Deletes the sessions whose account is gone: a login that ran at the same time as {@link
   * #delete} can store its session just after it. Returns how many.
   */
  int deleteLeftoverSessions() {
    return jdbc.sql(
            """
            DELETE FROM spring_session
            WHERE principal_name IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM users WHERE username = principal_name)
            """)
        .update();
  }

  /**
   * Whether the session is still valid: its account exists, with the same id and name (ADR 0016),
   * and the password it logged in with (ADR 0017). The name is checked too, so a session can't
   * outlive a database whose ids started again (e.g. a dev reset).
   */
  public boolean exists(AccountUser player) {
    return users.existsByIdAndUsernameAndPasswordVersion(
        player.id(), player.getUsername(), player.passwordVersion());
  }

  /** What {@link #checkPassword} found. */
  public enum PasswordCheck {
    RIGHT,
    WRONG,
    /** The account was deleted, e.g. from another session. */
    GONE
  }

  /** Whether the password is the logged-in player's, asked again before a change (ADR 0017). */
  public PasswordCheck checkPassword(AccountUser player, String password) {
    Optional<User> stored = users.findById(player.id()).filter(u -> isSameAccount(u, player));
    if (stored.isEmpty()) return PasswordCheck.GONE;
    return passwordEncoder.matches(password, stored.get().passwordHash())
        ? PasswordCheck.RIGHT
        : PasswordCheck.WRONG;
  }

  /** The account after a new password: its new version, and where to send the notice. */
  public record NewPassword(long id, String username, String email, int passwordVersion) {

    /** The player for a session that logs in with the new password. */
    public AccountUser player() {
      return new AccountUser(id, username, null, passwordVersion);
    }
  }

  /**
   * The logged-in player's new password (ADR 0017). Ends every session that logged in with the old
   * one (the version goes up), and makes the links sent before unusable.
   *
   * <p>Only if the password is still the one this session logged in with: a reset made meanwhile
   * (e.g. by the owner, against someone who has their old password) is never overwritten, and this
   * session has ended anyway.
   *
   * @throws AccountGoneException if the account was deleted or got a new password meanwhile
   */
  public NewPassword changePassword(AccountUser player, String newPassword) {
    // Hashed before the transaction: the row lock and the connection aren't held for it.
    String hash = encode(newPassword);
    return transactions.execute(status -> {
      if (tokens.lockAccount(player.id()).isEmpty()) {
        throw new AccountGoneException(player.id());
      }
      return storeNewPassword(player.id(), player.getUsername(), player.passwordVersion(), hash)
          .orElseThrow(() -> new AccountGoneException(player.id()));
    });
  }

  /** The stored form of a password; slow on purpose, so call it outside a transaction. */
  String encode(String password) {
    return passwordEncoder.encode(password);
  }

  /**
   * Stores a new password, already {@link #encode encoded}, for the account, in the caller's
   * transaction, with the account locked ({@code AccountTokens} lock order). Only if the account
   * has this name and password version (each unless null). Makes a reset link and an address
   * waiting for confirmation unusable: a link asked for by someone who had the old password must
   * not outlive it.
   */
  Optional<NewPassword> storeNewPassword(
      long id, String username, Integer passwordVersion, String passwordHash) {
    Optional<NewPassword> changed =
        jdbc.sql(
                """
                UPDATE users
                SET password_hash = :hash, password_version = password_version + 1
                WHERE id = :id
                  AND (CAST(:username AS text) IS NULL OR username = :username)
                  AND (CAST(:version AS integer) IS NULL OR password_version = :version)
                RETURNING id, username, email, password_version
                """)
            .param("hash", passwordHash)
            .param("id", id)
            .param("username", username)
            .param("version", passwordVersion)
            .query((rows, n) ->
                new NewPassword(
                    rows.getLong("id"),
                    rows.getString("username"),
                    rows.getString("email"),
                    rows.getInt("password_version")))
            .optional();
    if (changed.isPresent()) {
      tokens.delete(id, Purpose.RESET_PASSWORD);
      tokens.delete(id, Purpose.CONFIRM_EMAIL);
    }
    return changed;
  }

  /** The account screen's view of the player (ADR 0017). */
  /**
   * The account page's details.
   *
   * @param createdAt when the account was registered
   * @param roundsSaved how many rounds the player has saved (ADR 0022)
   */
  public record AccountView(
      String username, String email, String pendingEmail, Instant createdAt, int roundsSaved) {}

  /**
   * The player's account, with the address waiting for confirmation, if any.
   *
   * @throws AccountGoneException if the account was deleted meanwhile
   */
  public AccountView view(AccountUser player) {
    User user =
        users
            .findById(player.id())
            .filter(u -> isSameAccount(u, player))
            .orElseThrow(() -> new AccountGoneException(player.id()));
    int rounds =
        jdbc.sql("SELECT count(*) FROM rounds WHERE user_id = :userId")
            .param("userId", user.id())
            .query(Integer.class)
            .single();
    return new AccountView(
        user.username(),
        user.email(),
        tokens.pendingEmail(user.id()).orElse(null),
        user.createdAt(),
        rounds);
  }

  private static boolean isSameAccount(User user, AccountUser player) {
    return user.username().equals(player.getUsername());
  }

  /** Finds the account ignoring case; the returned name is the one stored, as typed then. */
  @Override
  public UserDetails loadUserByUsername(String username) {
    return users
        .findByUsernameIgnoreCase(username)
        .map(AccountService::toUserDetails)
        .orElseThrow(() -> new UsernameNotFoundException("No such user"));
  }

  /**
   * Called after a successful login whose hash uses an outdated algorithm. The upgrade is only an
   * improvement: if it fails, the login still succeeds with the old hash, and the next login tries
   * again.
   */
  @Override
  public UserDetails updatePassword(UserDetails user, String newEncodedPassword) {
    // By id and name, like delete: never another account that took the name meanwhile. And only
    // if the password is still the one just checked: a new password (ADR 0017) set meanwhile
    // must not be replaced by the old one, re-hashed.
    if (!(user instanceof AccountUser player)) return user;
    try {
      int updated =
          jdbc.sql(
                  """
                  UPDATE users SET password_hash = :hash
                  WHERE id = :id AND username = :username AND password_version = :version
                  """)
              .param("hash", newEncodedPassword)
              .param("id", player.id())
              .param("username", player.getUsername())
              .param("version", player.passwordVersion())
              .update();
      return updated == 1
          ? new AccountUser(
              player.id(), player.getUsername(), newEncodedPassword, player.passwordVersion())
          : user;
    } catch (DataAccessException e) {
      log.warn(
          "Could not upgrade the password hash of {}; keeping the old one", user.getUsername(), e);
      return user;
    }
  }

  /** With the hash, for Spring Security to check; it erases the hash after the login. */
  private static UserDetails toUserDetails(User user) {
    return new AccountUser(user.id(), user.username(), user.passwordHash(), user.passwordVersion());
  }
}
