package io.github.kiple03.geoquiz.account;

import java.time.Instant;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Table;

/**
 * A player account, a row of {@code users} (ADR 0011). The username is stored as typed; it is
 * unique regardless of case.
 *
 * @param id null until saved; the database generates it
 * @param passwordHash with its algorithm prefix, e.g. {@code {bcrypt}$2a$...}
 */
@Table("users")
public record User(@Id Long id, String username, String passwordHash, Instant createdAt) {

  static User create(String username, String passwordHash) {
    return new User(null, username, passwordHash, Instant.now());
  }

  User withPasswordHash(String newHash) {
    return new User(id, username, newHash, createdAt);
  }
}
