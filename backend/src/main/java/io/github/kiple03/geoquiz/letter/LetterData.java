package io.github.kiple03.geoquiz.letter;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.text.Normalizer;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * How many countries begin with each letter (ADR 0077), from the generated {@code countries.json}:
 * the first letter of the name the game shows, territories left out. Keep in step with the
 * frontend's {@code lettersOf}.
 */
@Component
class LetterData {

  private static final String RESOURCE = "data/countries.json";

  private final Map<String, Integer> totals = new TreeMap<>();

  LetterData() {
    try (InputStream in = new ClassPathResource(RESOURCE).getInputStream()) {
      for (JsonNode country : JsonMapper.builder().build().readTree(in)) {
        if (!country.get("isCountry").asBoolean()) continue;
        String name = Normalizer.normalize(country.get("name").asString(), Normalizer.Form.NFD);
        totals.merge(name.substring(0, 1).toUpperCase(Locale.ROOT), 1, Integer::sum);
      }
    } catch (IOException e) {
      throw new UncheckedIOException(
          "Could not read " + RESOURCE + "; the Maven build copies it from frontend/public/data",
          e);
    }
  }

  /** The letters and how many countries each has, from A. */
  Map<String, Integer> totals() {
    return totals;
  }
}
