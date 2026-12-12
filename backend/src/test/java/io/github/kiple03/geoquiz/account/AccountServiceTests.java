package io.github.kiple03.geoquiz.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.AdditionalAnswers.delegatesTo;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.withSettings;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionOperations;

/** Same context as AuthApiTests, so it shares its database container. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class AccountServiceTests {

  @Autowired private UserRepository users;
  @Autowired private PasswordEncoder passwordEncoder;
  @Autowired private AuthenticationManager authenticationManager;
  @Autowired private AccountTokens tokens;
  @Autowired private JdbcClient jdbc;
  @Autowired private AccountService accounts;
  @Autowired private EmailService emails;
  @Autowired private TransactionOperations transactions;

  private AccountService withRepository(UserRepository repository) {
    return new AccountService(repository, passwordEncoder, tokens, jdbc, transactions);
  }

  /**
   * Two registrations of one name at once: both find the name free, and the second insert hits the
   * unique index. That must be a 409 (UsernameTakenException), not a 500.
   */
  @Test
  void aRegistrationThatLosesTheRaceIsUsernameTaken() {
    String name = "race" + System.nanoTime() % 1_000_000_000L;
    accounts.register(name, "first password");

    // The real repository, except that the "is the name free?" check misses the first row.
    UserRepository racing =
        mock(UserRepository.class, withSettings().defaultAnswer(delegatesTo(users)));
    doReturn(Optional.empty()).when(racing).findByUsernameIgnoreCase(anyString());

    assertThatThrownBy(() -> withRepository(racing).register(name.toUpperCase(), "pw2"))
        .isInstanceOf(UsernameTakenException.class);
  }

  /** A hash from an older algorithm is replaced by the current one on the next login. */
  @Test
  void anOutdatedHashIsUpgradedOnLogin() {
    String name = "old" + System.nanoTime() % 1_000_000_000L;
    users.save(User.create(name, "{noop}old password"));

    authenticationManager.authenticate(
        UsernamePasswordAuthenticationToken.unauthenticated(name, "old password"));

    assertThat(users.findByUsernameIgnoreCase(name).orElseThrow().passwordHash())
        .startsWith("{bcrypt}");
  }

  /** The upgrade only improves the stored hash: if saving it fails, the login still works. */
  @Test
  void aFailedHashUpgradeKeepsTheLogin() {
    String name = "keep" + System.nanoTime() % 1_000_000_000L;
    accounts.register(name, "first password");
    JdbcClient failing = mock(JdbcClient.class);
    when(failing.sql(anyString())).thenThrow(new CannotGetJdbcConnectionException("db down"));
    UserDetails user = accounts.loadUserByUsername(name);

    UserDetails result =
        new AccountService(users, passwordEncoder, tokens, failing, transactions)
            .updatePassword(user, "{x}y");

    assertThat(result).isSameAs(user);
  }

  /** All or nothing (ADR 0033): no "try again later" for an account that is already gone. */
  @Test
  void aDeletionThatCannotEndTheSessionsDeletesNothing() {
    String name = "stay" + System.nanoTime() % 1_000_000_000L;
    AccountUser player = AccountUser.of(accounts.register(name, "first password"));
    JdbcClient failing = mock(JdbcClient.class);
    when(failing.sql(anyString())).thenThrow(new CannotGetJdbcConnectionException("db down"));
    AccountService service =
        new AccountService(users, passwordEncoder, tokens, failing, transactions);

    assertThatThrownBy(() -> service.delete(player, "first password"))
        .isInstanceOf(CannotGetJdbcConnectionException.class);

    assertThat(accounts.exists(player)).isTrue();
  }

  /** A login at the same moment as the deletion can store its session after it. */
  @Test
  void aSessionLeftByADeletedAccountIsCleanedUp() {
    String kept = "kept" + System.nanoTime() % 1_000_000_000L;
    accounts.register(kept, "first password");
    storeSession(kept);
    storeSession("gone");

    accounts.deleteLeftoverSessions();

    assertThat(storedSessions(kept)).isEqualTo(1);
    assertThat(storedSessions("gone")).isZero();
  }

  private void storeSession(String username) {
    jdbc.sql(
            """
            INSERT INTO spring_session (primary_id, session_id, creation_time, last_access_time,
                max_inactive_interval, expiry_time, principal_name)
            VALUES (:id, :id, 0, 0, 60, 9999999999999, :name)
            """)
        .param("id", UUID.randomUUID().toString())
        .param("name", username)
        .update();
  }

  private int storedSessions(String username) {
    return jdbc.sql("SELECT count(*) FROM spring_session WHERE principal_name = :name")
        .param("name", username)
        .query(Integer.class)
        .single();
  }

  /**
   * A login that checked the old password while a new one was set (ADR 0017) must not store the old
   * password again, re-hashed: the upgrade only applies to the password version it checked.
   */
  @Test
  void aHashUpgradeNeverUndoesANewPassword() {
    String name = "newpw" + System.nanoTime() % 1_000_000_000L;
    accounts.register(name, "first password");
    UserDetails old = accounts.loadUserByUsername(name);
    AccountUser player = (AccountUser) old;
    accounts.changePassword(player, "second password");

    UserDetails result = accounts.updatePassword(old, "{noop}first password");

    assertThat(result).isSameAs(old);
    assertThat(
            passwordEncoder.matches(
                "second password",
                users.findByUsernameIgnoreCase(name).orElseThrow().passwordHash()))
        .isTrue();
  }

  /**
   * A login of an account deleted meanwhile, whose name a new account took, never upgrades the new
   * account's hash (ADR 0016): the upgrade goes by id.
   */
  @Test
  void aHashUpgradeNeverReachesANewAccountWithTheSameName() {
    String name = "reuse" + System.nanoTime() % 1_000_000_000L;
    accounts.register(name, "first password");
    UserDetails old = accounts.loadUserByUsername(name);
    users.deleteById(((AccountUser) old).id());
    String newHash = accounts.register(name, "second password").passwordHash();

    UserDetails result = accounts.updatePassword(old, "{noop}first password");

    assertThat(result).isSameAs(old);
    assertThat(users.findByUsernameIgnoreCase(name).orElseThrow().passwordHash())
        .isEqualTo(newHash);
  }

  /**
   * Two password changes from one session at once: the second checked the old password, but the
   * first changed it meanwhile. The second must fail (its session's version is gone), not set a
   * password nobody confirmed against the current one.
   */
  @Test
  void aPasswordChangeFromAnOutdatedSessionFails() {
    String name = "stale" + System.nanoTime() % 1_000_000_000L;
    accounts.register(name, "first password");
    AccountUser player = (AccountUser) accounts.loadUserByUsername(name);
    accounts.changePassword(player, "second password");

    assertThatThrownBy(() -> accounts.changePassword(player, "third password"))
        .isInstanceOf(AccountGoneException.class);

    assertThat(
            passwordEncoder.matches(
                "second password",
                users.findByUsernameIgnoreCase(name).orElseThrow().passwordHash()))
        .isTrue();
  }

  /**
   * A confirmation asked for from a session whose password was changed meanwhile (e.g. by the
   * owner, against someone who had the old one): refused, so no link outlives that password.
   */
  @Test
  void aConfirmationFromAnOutdatedSessionIsRefused() {
    String name = "stalemail" + System.nanoTime() % 1_000_000_000L;
    accounts.register(name, "first password");
    AccountUser player = (AccountUser) accounts.loadUserByUsername(name);
    accounts.changePassword(player, "second password");

    assertThatThrownBy(() -> emails.sendConfirmation(player, name + "@example.org"))
        .isInstanceOf(AccountGoneException.class);

    assertThat(tokens.pendingEmail(player.id())).isEmpty();
  }
}
