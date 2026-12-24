package io.github.kiple03.geoquiz.account;

import io.github.kiple03.geoquiz.web.InvalidFieldsException;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Which usernames nobody can register, besides the format (ADR 0065): those that look like the site
 * or the people running it, and those with a word no name may have ({@link UsernameWords}, ADR
 * 0066). Only for new accounts: a login never checks this. The answer is the same for every refused
 * name.
 */
@Component
public class UsernameRules {

  /** Refused as the whole name or as a word in it, also in the plural, e.g. "The-Admins". */
  private static final Set<String> RESERVED =
      Set.of(
          "admin",
          "administrator",
          "mod",
          "moderator",
          "official",
          "security",
          "staff",
          "support",
          "sysadmin",
          "webmaster");

  /** Refused only as the whole name: in a longer one they are innocent, e.g. "root-beer". */
  private static final Set<String> RESERVED_ALONE = Set.of("owner", "root", "system");

  /**
   * Refused as the whole name, or with only a staff word or "team" beside it, e.g.
   * "PaperGlobe-Team". A fan's name is fine: "PaperGlobe-Fan".
   */
  private static final Set<String> SITE_NAMES = Set.of("paperglobe", "geoquiz");

  /**
   * @throws InvalidFieldsException on {@code username} if the name can't be registered
   */
  public void requireAllowed(String username) {
    if (isRefused(username)) {
      throw new InvalidFieldsException(Map.of("username", "can't be used. Please pick another"));
    }
  }

  static boolean isRefused(String username) {
    return isReserved(username) || UsernameWords.isIn(username);
  }

  private static final Set<String> RESERVED_FOLDED = folded(RESERVED);
  private static final Set<String> RESERVED_ALONE_FOLDED = folded(RESERVED_ALONE);
  private static final Set<String> SITE_NAMES_FOLDED = folded(SITE_NAMES);

  /** Where a word in a name ends: "_", "-", or a capital after a small letter ("TheAdmin"). */
  private static final Pattern BETWEEN_WORDS = Pattern.compile("[_-]+|(?<=[a-z])(?=[A-Z])");

  /** Case, "_", "-", digits around a word and digits that stand for letters don't count. */
  static boolean isReserved(String username) {
    String joined = username.replaceAll("[_-]", "");
    return isSiteName(joined)
        || isWordOf(RESERVED_FOLDED, joined)
        || isWordOf(RESERVED_ALONE_FOLDED, joined)
        || BETWEEN_WORDS.splitAsStream(username).anyMatch(word -> isWordOf(RESERVED_FOLDED, word));
  }

  /** What stands beside the site's name decides: nothing but digits, a staff word or "team". */
  private static boolean isSiteName(String joined) {
    String folded = fold(joined);
    for (String site : SITE_NAMES_FOLDED) {
      int at = folded.indexOf(site); // folding keeps the length, so it is there in joined too
      if (at < 0) continue;
      String rest = joined.substring(0, at) + joined.substring(at + site.length());
      if (rest.chars().allMatch(c -> isDigit((char) c))) return true;
      if (isWordOf(RESERVED_FOLDED, rest) || isWordOf(Set.of("team"), rest)) return true;
    }
    return false;
  }

  /**
   * A digit at either end can be a letter or not ("PaperGlob3", "admin1", "officia12"), so the word
   * is tried with every number of them left out.
   */
  private static boolean isWordOf(Set<String> reserved, String word) {
    for (int start = 0; start < word.length(); start++) {
      for (int end = word.length(); end > start; end--) {
        String name = fold(word.substring(start, end));
        if (reserved.contains(name)) return true;
        if (name.endsWith("s") && reserved.contains(name.substring(0, name.length() - 1))) {
          return true;
        }
        if (!isDigit(word.charAt(end - 1))) break;
      }
      if (!isDigit(word.charAt(start))) break;
    }
    return false;
  }

  private static boolean isDigit(char c) {
    return c >= '0' && c <= '9';
  }

  /** In lower case, with characters that look alike as one: "1", "l" and "i" are all "i". */
  private static String fold(String name) {
    return name.toLowerCase(Locale.ROOT)
        .replace('0', 'o')
        .replace('1', 'i')
        .replace('l', 'i')
        .replace('2', 'z')
        .replace('3', 'e')
        .replace('4', 'a')
        .replace('5', 's')
        .replace('6', 'g')
        .replace('7', 't')
        .replace('8', 'b')
        .replace('9', 'g');
  }

  private static Set<String> folded(Set<String> names) {
    return names.stream().map(UsernameRules::fold).collect(Collectors.toUnmodifiableSet());
  }
}
