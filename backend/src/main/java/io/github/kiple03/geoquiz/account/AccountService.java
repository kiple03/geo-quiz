package io.github.kiple03.geoquiz.account;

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
 * Player accounts (ADR 0011): registration, and the lookups Spring Security uses to log in.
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
    try {
      return users
          .findByUsernameIgnoreCase(user.getUsername())
          .map(stored -> toUserDetails(users.save(stored.withPasswordHash(newEncodedPassword))))
          .orElse(user);
    } catch (DataAccessException e) {
      log.warn(
          "Could not upgrade the password hash of {}; keeping the old one", user.getUsername(), e);
      return user;
    }
  }

  private static UserDetails toUserDetails(User user) {
    return org.springframework.security.core.userdetails.User.withUsername(user.username())
        .password(user.passwordHash())
        .build();
  }
}
