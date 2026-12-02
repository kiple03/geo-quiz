package io.github.kiple03.geoquiz.account;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.relational.core.conversion.DbActionExecutionException;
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

  private final UserRepository users;
  private final PasswordEncoder passwordEncoder;

  public AccountService(UserRepository users, PasswordEncoder passwordEncoder) {
    this.users = users;
    this.passwordEncoder = passwordEncoder;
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
    } catch (DbActionExecutionException e) {
      // Two registrations of the same name at once: the unique index catches the second.
      if (e.getCause() instanceof DuplicateKeyException) {
        throw new UsernameTakenException(username);
      }
      throw e;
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

  @Override
  public UserDetails updatePassword(UserDetails user, String newEncodedPassword) {
    User stored = users.findByUsernameIgnoreCase(user.getUsername()).orElseThrow();
    return toUserDetails(users.save(stored.withPasswordHash(newEncodedPassword)));
  }

  private static UserDetails toUserDetails(User user) {
    return org.springframework.security.core.userdetails.User.withUsername(user.username())
        .password(user.passwordHash())
        .build();
  }
}
