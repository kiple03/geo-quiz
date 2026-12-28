package io.github.kiple03.geoquiz.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Request and response bodies of the account endpoints (ADR 0011). */
final class AuthRequests {

  private AuthRequests() {}

  /** Same rule as the {@code users_username_format} check in the V1 migration. */
  static final String USERNAME_PATTERN = "^[A-Za-z0-9_-]{3,20}$";

  private static final java.util.regex.Pattern USERNAME =
      java.util.regex.Pattern.compile(USERNAME_PATTERN);

  /** Whether a name follows the account rules, so that an account can have it. */
  static boolean isPossibleUsername(String name) {
    return USERNAME.matcher(name).matches();
  }

  record RegisterRequest(
      @NotNull
          @Pattern(
              regexp = USERNAME_PATTERN,
              message = "must be 3 to 20 characters: letters, digits, _ or -")
          String username,
      @NotNull @Size(min = 8, message = "must be at least 8 characters long") @MaxUtf8Bytes(72)
          String password) {}

  /**
   * Only checks that both are there: any other wrong input is a failed login (401), not a malformed
   * request. The size caps keep huge inputs away from the password hashing. The password may be all
   * spaces ({@code @NotEmpty}, not {@code @NotBlank}), since registration accepts that.
   */
  record LoginRequest(
      @NotBlank @Size(max = 100) String username, @NotEmpty @Size(max = 1000) String password) {}

  /**
   * @param admin whether it is the site's admin (ADR 0071), who gets a link to the statistics; the
   *     server checks it again there
   */
  record UserResponse(String username, boolean admin) {}

  /** {@code user} is null for an anonymous visitor. */
  record SessionResponse(UserResponse user) {}
}
