package io.github.kiple03.geoquiz.account;

import java.util.Arrays;
import java.util.Locale;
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

  /** Ordinary words that have one of {@link #ANYWHERE} inside, taken out first. */
  private static final Pattern INNOCENT = Pattern.compile("snigger|niggard|whitt?ler");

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
                  Collectors.joining("|", "\\d*(?:", ")s?\\d*"), Pattern::compile));

  /** Refused only as the whole name: Korean names have it as a word, e.g. "Min-Kuk". */
  private static final Pattern WHOLE = Pattern.compile("\\d*" + spelled("kuk", true) + "\\d*");

  /** Where a word ends in a name: at _ or -, and before a capital after a small letter. */
  private static final Pattern WORD_ENDS = Pattern.compile("[_-]+|(?<=[a-z0-9])(?=[A-Z])");

  /** Whether the name has a word it may not have. */
  static boolean isIn(String username) {
    String joined = username.replaceAll("[_-]", "").toLowerCase(Locale.ROOT);
    return ANYWHERE.matcher(INNOCENT.matcher(joined).replaceAll(" ")).find()
        || WHOLE.matcher(joined).matches()
        || ALONE.matcher(joined).matches()
        || WORD_ENDS
            .splitAsStream(username)
            .anyMatch(word -> ALONE.matcher(word.toLowerCase(Locale.ROOT)).matches());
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
      String one = lookAlikes(letter);
      if (strict) {
        pattern.append("(?:%s{%d}|%s{%d,})".formatted(one, times, one, Math.max(3, times)));
      } else {
        pattern.append("%s{%d,}".formatted(one, times));
      }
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
