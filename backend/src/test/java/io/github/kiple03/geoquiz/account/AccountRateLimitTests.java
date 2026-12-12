package io.github.kiple03.geoquiz.account;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import io.github.kiple03.geoquiz.account.AccountController.DeleteAccountRequest;
import io.github.kiple03.geoquiz.account.AccountService.Deletion;
import io.github.kiple03.geoquiz.auth.SessionLogin;
import io.github.kiple03.geoquiz.ratelimit.RateLimit;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.security.AccountSessions;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.web.csrf.CsrfTokenRepository;

/**
 * Which password checks of a deletion count as failed logins (ADR 0015, 0016), including a server
 * error, which can't be caused over HTTP. The controller is called directly.
 */
class AccountRateLimitTests {

  private final AccountService accounts = mock(AccountService.class);
  private final RateLimits limits = mock(RateLimits.class);
  private final RateLimit loginAccount = mock(RateLimit.class);
  private final AccountController controller =
      new AccountController(
          accounts,
          mock(EmailService.class),
          mock(AccountMails.class),
          limits,
          mock(SessionLogin.class),
          mock(AccountSessions.class),
          mock(CsrfTokenRepository.class));
  private final AccountUser ann = new AccountUser(7L, "Ann", null, 0);
  private final DeleteAccountRequest body = new DeleteAccountRequest("secret12");

  @BeforeEach
  void limits() {
    when(limits.loginAccount()).thenReturn(loginAccount);
  }

  private void delete() {
    controller.delete(ann, body, new MockHttpServletRequest(), new MockHttpServletResponse());
  }

  @Test
  void aWrongPasswordKeepsTheToken() {
    when(accounts.delete(ann, "secret12")).thenReturn(Deletion.WRONG_PASSWORD);

    assertThatThrownBy(this::delete).isInstanceOf(InvalidFieldsException.class);

    verify(loginAccount).take("ann");
    verify(loginAccount, never()).giveBack(anyString());
  }

  @ParameterizedTest
  @EnumSource(
      value = Deletion.class,
      names = {"DELETED", "GONE"})
  void anAnswerWithoutAWrongPasswordGivesTheTokenBack(Deletion result) {
    when(accounts.delete(ann, "secret12")).thenReturn(result);

    delete();

    verify(loginAccount).take("ann");
    verify(loginAccount).giveBack("ann");
  }

  @Test
  void aServerErrorGivesTheTokenBack() {
    RuntimeException down = new CannotGetJdbcConnectionException("db down");
    when(accounts.delete(any(), anyString())).thenThrow(down);

    assertThatThrownBy(this::delete).isSameAs(down);

    verify(loginAccount).giveBack("ann");
  }
}
