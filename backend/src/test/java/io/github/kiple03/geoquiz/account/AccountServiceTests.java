package io.github.kiple03.geoquiz.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.AdditionalAnswers.delegatesTo;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.withSettings;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;

/** Same context as AuthApiTests, so it shares its database container. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class AccountServiceTests {

  @Autowired private UserRepository users;
  @Autowired private PasswordEncoder passwordEncoder;
  @Autowired private AuthenticationManager authenticationManager;

  /**
   * Two registrations of one name at once: both find the name free, and the second insert hits the
   * unique index. That must be a 409 (UsernameTakenException), not a 500.
   */
  @Test
  void aRegistrationThatLosesTheRaceIsUsernameTaken() {
    String name = "race" + System.nanoTime() % 1_000_000_000L;
    new AccountService(users, passwordEncoder).register(name, "first password");

    // The real repository, except that the "is the name free?" check misses the first row.
    UserRepository racing =
        mock(UserRepository.class, withSettings().defaultAnswer(delegatesTo(users)));
    doReturn(Optional.empty()).when(racing).findByUsernameIgnoreCase(anyString());

    assertThatThrownBy(
            () -> new AccountService(racing, passwordEncoder).register(name.toUpperCase(), "pw2"))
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
    new AccountService(users, passwordEncoder).register(name, "first password");
    UserRepository failing =
        mock(UserRepository.class, withSettings().defaultAnswer(delegatesTo(users)));
    doThrow(new CannotGetJdbcConnectionException("db down")).when(failing).save(any());
    UserDetails user = new AccountService(users, passwordEncoder).loadUserByUsername(name);

    UserDetails result = new AccountService(failing, passwordEncoder).updatePassword(user, "{x}y");

    assertThat(result).isSameAs(user);
  }

  /**
   * A login of an account deleted meanwhile, whose name a new account took, never upgrades the new
   * account's hash (ADR 0016): the upgrade goes by id.
   */
  @Test
  void aHashUpgradeNeverReachesANewAccountWithTheSameName() {
    String name = "reuse" + System.nanoTime() % 1_000_000_000L;
    AccountService accounts = new AccountService(users, passwordEncoder);
    accounts.register(name, "first password");
    UserDetails old = accounts.loadUserByUsername(name);
    users.deleteById(((AccountUser) old).id());
    String newHash = accounts.register(name, "second password").passwordHash();

    UserDetails result = accounts.updatePassword(old, "{noop}first password");

    assertThat(result).isSameAs(old);
    assertThat(users.findByUsernameIgnoreCase(name).orElseThrow().passwordHash())
        .isEqualTo(newHash);
  }
}
