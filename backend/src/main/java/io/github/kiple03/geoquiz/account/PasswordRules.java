package io.github.kiple03.geoquiz.account;

import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * What a new password may not be (ADR 0065), besides its length: one of the most common passwords,
 * the site's name, or the account's username. Case doesn't count. Only for new passwords: a login
 * never checks this.
 *
 * <p>The list is the 10 000 most common passwords of at least 8 characters, in lower case, most
 * common first (source in ADR 0065).
 */
@Component
public class PasswordRules {

  /** Compared without spaces, "_" and "-". */
  private static final Set<String> SITE_NAMES = Set.of("paperglobe", "geoquiz");

  private final Set<String> common;

  public PasswordRules() {
    var list = new ClassPathResource("account/common-passwords.txt");
    try (var lines =
        new BufferedReader(new InputStreamReader(list.getInputStream(), StandardCharsets.UTF_8))) {
      common = lines.lines().collect(Collectors.toUnmodifiableSet());
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  /**
   * @param field the request's field to report, e.g. {@code newPassword}
   * @throws InvalidFieldsException if too many people use this password
   */
  public void requireUncommon(String password, String field) {
    String key = password.toLowerCase(Locale.ROOT);
    if (common.contains(key) || SITE_NAMES.contains(key.replaceAll("[ _-]", ""))) {
      throw new InvalidFieldsException(Map.of(field, "is too common. Please pick another"));
    }
  }

  /**
   * @param field the request's field to report, e.g. {@code newPassword}
   * @throws InvalidFieldsException if the password is the username, which everybody can see
   */
  public void requireNotUsername(String password, String username, String field) {
    if (password.equalsIgnoreCase(username)) {
      throw new InvalidFieldsException(Map.of(field, "can't be your username"));
    }
  }
}
