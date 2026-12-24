package io.github.kiple03.geoquiz.auth;

import io.github.kiple03.geoquiz.account.AccountMails;
import io.github.kiple03.geoquiz.account.AccountService.NewPassword;
import io.github.kiple03.geoquiz.account.EmailAddress;
import io.github.kiple03.geoquiz.account.EmailService;
import io.github.kiple03.geoquiz.account.EmailService.Confirmed;
import io.github.kiple03.geoquiz.account.EmailTakenException;
import io.github.kiple03.geoquiz.account.PasswordResetService;
import io.github.kiple03.geoquiz.account.PasswordRules;
import io.github.kiple03.geoquiz.ratelimit.ClientAddress;
import io.github.kiple03.geoquiz.ratelimit.RateLimits;
import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.Locale;
import java.util.function.Supplier;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Password reset and email confirmation through mail links (ADR 0017). Public: the player has no
 * session, or opened the link on another device (SecurityConfig).
 */
@RestController
class PasswordResetController {

  private final PasswordResetService resets;
  private final EmailService emails;
  private final AccountMails mails;
  private final RateLimits limits;
  private final PasswordRules passwords;

  PasswordResetController(
      PasswordResetService resets,
      EmailService emails,
      AccountMails mails,
      RateLimits limits,
      PasswordRules passwords) {
    this.resets = resets;
    this.emails = emails;
    this.mails = mails;
    this.limits = limits;
    this.passwords = passwords;
  }

  /** A username or a confirmed email address. */
  record ResetRequest(
      @NotBlank(message = "is required")
          @Size(max = EmailAddress.MAX_LENGTH, message = "is too long")
          String account) {}

  /**
   * Sends a reset link to the account's confirmed address, if there is one: always 202, whether an
   * account matched or not, so the answer tells nothing. Every request takes a token from the
   * address limit, the only refusal that shows (429); the mail limits refuse silently. The answer
   * doesn't wait for the mail server.
   */
  @PostMapping("/auth/password-reset")
  @ResponseStatus(HttpStatus.ACCEPTED)
  void requestReset(@Valid @RequestBody ResetRequest body, HttpServletRequest request) {
    ClientAddress address = ClientAddress.of(request);
    limits.resetAddress().take(address);
    String account = body.account().strip();
    try {
      // No username has "@"; a name or address outside the rules can't be any account's.
      if (account.contains("@")) {
        if (EmailAddress.isValid(account)) resets.requestByEmail(account, address);
      } else if (AuthRequests.isPossibleUsername(account)) {
        resets.requestByUsername(account, address);
      }
    } catch (RuntimeException e) {
      // The server couldn't answer (e.g. the database is down): not a request that counts.
      limits.resetAddress().giveBack(address);
      throw e;
    }
  }

  /** The password follows the registration rules (ADRs 0011, 0065). */
  record ResetConfirmRequest(
      @NotNull(message = "is required") @Size(max = 100) String token,
      @NotNull(message = "is required")
          @Size(min = 8, message = "must be at least 8 characters long")
          @MaxUtf8Bytes(72)
          String password) {}

  record ResetResponse(String username) {}

  /**
   * Sets the new password with the link's token: 200 with the username, for the login form. Does
   * not log in. Every session of the account ends; its failed logins are forgotten, so an owner
   * locked out by someone else's guesses (ADR 0015) gets in; the confirmed address gets a notice. A
   * token that is unknown, expired or used is one 400 on {@code token}. The password is checked
   * first, so one that is refused doesn't use up the link.
   */
  @PostMapping("/auth/password-reset/confirm")
  ResetResponse reset(@Valid @RequestBody ResetConfirmRequest body, HttpServletRequest request) {
    passwords.requireUncommon(body.password(), "password");
    NewPassword changed =
        withAuthAddressLimit(request, () -> resets.reset(body.token(), body.password()));
    limits.loginAccount().forget(changed.username().toLowerCase(Locale.ROOT));
    if (changed.email() != null) mails.passwordChanged(changed.email(), changed.username(), false);
    return new ResetResponse(changed.username());
  }

  record ConfirmEmailRequest(@NotNull(message = "is required") @Size(max = 100) String token) {}

  record ConfirmEmailResponse(String email) {}

  /**
   * Makes the link's address the account's: 200 with the address (never the account's name). 409 if
   * another account has it, 400 on {@code token} for a bad link. The old address, if any, gets a
   * notice.
   */
  @PostMapping("/auth/confirm-email")
  ConfirmEmailResponse confirmEmail(
      @Valid @RequestBody ConfirmEmailRequest body, HttpServletRequest request) {
    Confirmed confirmed = withAuthAddressLimit(request, () -> emails.confirm(body.token()));
    if (confirmed.previous() != null && !confirmed.previous().equalsIgnoreCase(confirmed.email())) {
      mails.emailChanged(confirmed.previous(), confirmed.username(), confirmed.email());
    }
    return new ConfirmEmailResponse(confirmed.email());
  }

  /**
   * Takes a token from the login and registration address limit (ADR 0015): these endpoints are
   * public and cost a write or a hash. A bad link, a taken address or a refused password counts as
   * an attempt; an error that kept the server from answering gives the token back.
   */
  private <T> T withAuthAddressLimit(HttpServletRequest request, Supplier<T> work) {
    ClientAddress address = ClientAddress.of(request);
    limits.authAddress().take(address);
    try {
      return work.get();
    } catch (InvalidFieldsException | EmailTakenException e) {
      throw e;
    } catch (RuntimeException e) {
      limits.authAddress().giveBack(address);
      throw e;
    }
  }
}
