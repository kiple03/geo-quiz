package io.github.kiple03.geoquiz.account;

import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Which usernames nobody can register, besides the format (ADR 0065): those that look like the site
 * or the people running it. Only for new accounts: a login never checks this. The answer is the
 * same for every refused name.
 */
@Component
public class UsernameRules {

  /** Refused as the whole name. */
  private static final Set<String> RESERVED =
      Set.of(
          "admin",
          "administrator",
          "mod",
          "moderator",
          "official",
          "owner",
          "root",
          "security",
          "staff",
          "support",
          "sysadmin",
          "system",
          "webmaster");

  /** Refused anywhere in a name, e.g. "PaperGlobe-Team". */
  private static final Set<String> SITE_NAMES = Set.of("paperglobe", "geoquiz");

  /**
   * @throws InvalidFieldsException on {@code username} if the name can't be registered
   */
  public void requireAllowed(String username) {
    if (isReserved(username)) {
      throw new InvalidFieldsException(Map.of("username", "can't be used. Please pick another"));
    }
  }

  private static final Set<String> RESERVED_FOLDED = folded(RESERVED);
  private static final Set<String> SITE_NAMES_FOLDED = folded(SITE_NAMES);

  /**
   * Case, "_", "-", digits at the end and digits that stand for letters don't count. A digit at the
   * end can be either ("admin1", "PaperGlob3"), so the name is tried both ways.
   */
  static boolean isReserved(String username) {
    String name = username.toLowerCase(Locale.ROOT).replaceAll("[_-]", "");
    return isReservedFolded(fold(name)) || isReservedFolded(fold(name.replaceAll("[0-9]+$", "")));
  }

  private static boolean isReservedFolded(String name) {
    return RESERVED_FOLDED.contains(name) || SITE_NAMES_FOLDED.stream().anyMatch(name::contains);
  }

  /** Characters that look alike become one: "1", "l" and "i" are all "i". */
  private static String fold(String name) {
    return name.replace('0', 'o')
        .replace('1', 'i')
        .replace('l', 'i')
        .replace('3', 'e')
        .replace('4', 'a')
        .replace('5', 's');
  }

  private static Set<String> folded(Set<String> names) {
    return names.stream().map(UsernameRules::fold).collect(Collectors.toUnmodifiableSet());
  }
}
