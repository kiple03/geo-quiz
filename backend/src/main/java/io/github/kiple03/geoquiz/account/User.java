package io.github.kiple03.geoquiz.account;

import java.time.Instant;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Table;

/**
 * A player account, a row of {@code users} (ADR 0011). The username is stored as typed; it is
 * unique regardless of case. Only saved whole when created: later changes are SQL updates of just
 * the columns they change, so two of them at once can't undo each other.
 *
 * @param id null until saved; the database generates it
 * @param passwordHash with its algorithm prefix, e.g. {@code {bcrypt}$2a$...}
 * @param email the confirmed address, or null (ADR 0017)
 * @param passwordVersion goes up with every new password (ADR 0017)
 */
@Table("users")
public record User(
    @Id Long id,
    String username,
    String passwordHash,
    Instant createdAt,
    String email,
    int passwordVersion) {

  static User create(String username, String passwordHash) {
    return new User(null, username, passwordHash, Instant.now(), null, 0);
  }
}
