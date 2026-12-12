package io.github.kiple03.geoquiz.account;

import java.io.Serial;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import org.springframework.security.core.CredentialsContainer;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

/**
 * The logged-in player, as the session holds them (ADR 0016): the account's id with its name, and
 * the password version it logged in with (ADR 0017). Code that reads the player's rows uses {@link
 * #id()}, never the name: ids are never reused, while a deleted account's name can be taken by a
 * new one.
 *
 * <p>The password hash is only here while Spring Security checks a login; it is erased before the
 * login is stored in the session. Sessions are stored in the database with Java serialization (ADR
 * 0033): a change to the fields logs everyone out, unless {@code serialVersionUID} stays and the
 * old form still reads well.
 */
public final class AccountUser implements UserDetails, CredentialsContainer {

  @Serial private static final long serialVersionUID = 2L;

  private final long id;
  private final String username;
  private final int passwordVersion;
  private String passwordHash;

  AccountUser(long id, String username, String passwordHash, int passwordVersion) {
    this.id = id;
    this.username = Objects.requireNonNull(username);
    this.passwordHash = passwordHash;
    this.passwordVersion = passwordVersion;
  }

  /** The player in a session: no password hash. */
  public static AccountUser of(User user) {
    return new AccountUser(user.id(), user.username(), null, user.passwordVersion());
  }

  /** The account's id in {@code users}. */
  public long id() {
    return id;
  }

  /**
   * The account's {@code password_version} when this session logged in (ADR 0017). A session with
   * an older one ends on its next request.
   */
  public int passwordVersion() {
    return passwordVersion;
  }

  /** As stored: the spelling the player registered with. */
  @Override
  public String getUsername() {
    return username;
  }

  @Override
  public String getPassword() {
    return passwordHash;
  }

  @Override
  public Collection<? extends GrantedAuthority> getAuthorities() {
    return List.of();
  }

  @Override
  public void eraseCredentials() {
    passwordHash = null;
  }

  /** The same account: the same id. */
  @Override
  public boolean equals(Object other) {
    return other instanceof AccountUser that && id == that.id;
  }

  @Override
  public int hashCode() {
    return Long.hashCode(id);
  }

  @Override
  public String toString() {
    return "AccountUser[id="
        + id
        + ", username="
        + username
        + ", passwordVersion="
        + passwordVersion
        + "]";
  }
}
