package io.github.kiple03.geoquiz.account;

import java.util.Optional;
import org.springframework.data.jdbc.repository.query.Query;
import org.springframework.data.repository.ListCrudRepository;

public interface UserRepository extends ListCrudRepository<User, Long> {

  /** Ignores case, like the unique index on {@code lower(username)} that serves it. */
  @Query("SELECT * FROM users WHERE lower(username) = lower(:username)")
  Optional<User> findByUsernameIgnoreCase(String username);

  /** The account with this confirmed address, ignoring case (ADR 0017); at most one. */
  @Query("SELECT * FROM users WHERE lower(email) = lower(:email)")
  Optional<User> findByEmailIgnoreCase(String email);

  /**
   * Whether a session's account still exists, with the password it logged in with (ADR 0016, 0017).
   * Exact name, as stored.
   */
  boolean existsByIdAndUsernameAndPasswordVersion(long id, String username, int passwordVersion);
}
