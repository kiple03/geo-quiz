package io.github.kiple03.geoquiz.account;

import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsPasswordService;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

/**
 * Player accounts (ADR 0011): registration, deletion (ADR 0016), and the lookups Spring Security
 * uses to log in and to check that a session's account still exists.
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

  public AccountService(UserRepository users, PasswordEncoder passwordEncoder) {
    this.users = users;
    this.passwordEncoder = passwordEncoder;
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
   */
  public Deletion delete(AccountUser player, String password) {
    Optional<User> stored = users.findById(player.id()).filter(u -> isSameAccount(u, player));
    if (stored.isEmpty()) return Deletion.GONE;
    if (!passwordEncoder.matches(password, stored.get().passwordHash())) {
      return Deletion.WRONG_PASSWORD;
    }
    users.deleteById(player.id());
    return Deletion.DELETED;
  }

  /**
   * Whether the session's account still exists: the same id with the same name. The name is checked
   * too, so a session can't outlive a database whose ids started again (e.g. a dev reset).
   */
  public boolean exists(AccountUser player) {
    return users.existsByIdAndUsername(player.id(), player.getUsername());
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
    // By id and name, like delete: never another account that took the name meanwhile.
    if (!(user instanceof AccountUser player)) return user;
    try {
      return users
          .findById(player.id())
          .filter(stored -> isSameAccount(stored, player))
          .map(stored -> toUserDetails(users.save(stored.withPasswordHash(newEncodedPassword))))
          .orElse(user);
    } catch (DataAccessException e) {
      log.warn(
          "Could not upgrade the password hash of {}; keeping the old one", user.getUsername(), e);
      return user;
    }
  }

  /** With the hash, for Spring Security to check; it erases the hash after the login. */
  private static UserDetails toUserDetails(User user) {
    return new AccountUser(user.id(), user.username(), user.passwordHash());
  }
}
