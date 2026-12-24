package io.github.kiple03.geoquiz.account;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * The words no username may have: slurs, hate and strong sexual words, in English and Norwegian.
 * Names are public, on the leaderboards and players' pages. Clear cases only: mild swearing passes,
 * and so does a word that is also a common name or an ordinary word. A name that slips through is
 * hidden by hand ({@code users.hidden_from_leaderboards}).
 */
final class UsernameWords {

  private UsernameWords() {}

  /**
   * Ordinary words that have one of {@link #ANYWHERE} inside: not looked at, where a word starts.
   */
  private static final Pattern INNOCENT = Pattern.compile("^(?:snigger|niggard|whitt?ler)");

  /** Refused wherever they are in a name: no ordinary word or place has them inside. */
  private static final Pattern ANYWHERE =
      Stream.of(
              // English
              "fuck nigger nigga faggot wetback raghead towelhead shemale",
              "blowjob cumshot gangbang bukkake deepthroat cocksuck buttplug porno",
              "masturbat pedophil paedophil childporn",
              "hitler siegheil neonazi whitepower",
              // Norwegian
              "pakkis svartskalle jodesvin joedesvin negerunge",
              "fittetryne kuksuger storkuk horunge voldtekt pedofil masturber")
          .flatMap(words -> Arrays.stream(words.split(" ")))
          .map(word -> spelled(word, false))
          .collect(Collectors.collectingAndThen(Collectors.joining("|"), Pattern::compile));

  /** Refused only as a word of their own: other words and names have them inside. */
  private static final Pattern ALONE =
      Stream.of(
              // English
              "dildo jizz cunt whore slut pussy cock penis vagina anal tits twat cum porn hentai incest",
              "rape raped rapist pedo nazi kkk chink gook spic paki tranny retard",
              // Norwegian
              "fitte fitta kuken pikk pikken hore ludder knull knulle runk runke",
              "voldta neger negeren negre svarting")
          .flatMap(words -> Arrays.stream(words.split(" ")))
          .map(word -> spelled(word, true))
          .collect(
              Collectors.collectingAndThen(
                  Collectors.joining("|", "\\d*(", ")s?"), Pattern::compile));

  /** Refused only as the whole name: Korean names have it as a word, e.g. "Min-Kuk". */
  private static final Pattern WHOLE = Pattern.compile("\\d*(" + spelled("kuk", true) + ")");

  /** Where a word ends in a name: at _ or -, and before a capital after a small letter. */
  private static final Pattern WORD_ENDS = Pattern.compile("[_-]+|(?<=[a-z0-9])(?=[A-Z])");

  /** Whether the name has a word it may not have. */
  static boolean isIn(String username) {
    List<String> words =
        WORD_ENDS.splitAsStream(username).map(word -> word.toLowerCase(Locale.ROOT)).toList();
    String joined = String.join("", words);
    String looked =
        words.stream()
            .map(word -> INNOCENT.matcher(word).replaceFirst(" "))
            .collect(Collectors.joining());
    return ANYWHERE.matcher(looked).results().anyMatch(match -> isWritten(match.group()))
        || is(WHOLE, joined)
        || is(ALONE, joined)
        || words.stream().anyMatch(word -> is(ALONE, word));
  }

  /** Digits at the end are a number: "Ana1950" is Ana. */
  private static boolean is(Pattern pattern, String word) {
    Matcher matcher = pattern.matcher(word.replaceFirst("\\d+$", ""));
    return matcher.matches() && isWritten(matcher.group(1));
  }

  /** Whether it is a word and not a number, such as a year, that only looks like one. */
  private static boolean isWritten(String found) {
    long digits = found.chars().filter(c -> c >= '0' && c <= '9').count();
    return digits * 2 <= found.length();
  }

  /**
   * The word as a pattern: digits count as the letters they look like, and a letter may be drawn
   * out. A double letter must stay one, so that Niger is a country. With {@code strict}, a letter
   * doubled just once is another word ("slutt" is Norwegian for "end").
   */
  private static String spelled(String word, boolean strict) {
    StringBuilder pattern = new StringBuilder();
    for (int from = 0, to; from < word.length(); from = to) {
      char letter = word.charAt(from);
      to = from + 1;
      while (to < word.length() && word.charAt(to) == letter) to++;
      int times = to - from;
      pattern.append("%s{%d}".formatted(lookAlikes(letter), times));
      int more = strict ? Math.max(1, 3 - times) : 1;
      pattern.append("(?:%s{%d,})?".formatted(letter, more));
    }
    return pattern.toString();
  }

  private static String lookAlikes(char letter) {
    return switch (letter) {
      case 'a' -> "[a4]";
      case 'b' -> "[b8]";
      case 'e' -> "[e3]";
      case 'g' -> "[g69]";
      case 'i' -> "[i1]";
      case 'l' -> "[l1]";
      case 'o' -> "[o0]";
      case 's' -> "[s5]";
      case 't' -> "[t7]";
      default -> String.valueOf(letter);
    };
  }
}
