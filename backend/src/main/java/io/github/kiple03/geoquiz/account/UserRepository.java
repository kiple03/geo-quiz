package io.github.kiple03.geoquiz.account;

import java.util.Optional;
import org.springframework.data.jdbc.repository.query.Query;
import org.springframework.data.repository.ListCrudRepository;

public interface UserRepository extends ListCrudRepository<User, Long> {

  /** Ignores case, like the unique index on {@code lower(username)} that serves it. */
  @Query("SELECT * FROM users WHERE lower(username) = lower(:username)")
  Optional<User> findByUsernameIgnoreCase(String username);

  /** Exact name, as stored: for a session's account (ADR 0016). */
  boolean existsByIdAndUsername(long id, String username);
}
