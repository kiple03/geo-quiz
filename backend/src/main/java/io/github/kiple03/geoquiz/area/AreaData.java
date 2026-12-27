package io.github.kiple03.geoquiz.area;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The counties and states of "States and counties" (ADR 0069): the ids in the generated {@code
 * areas/<country>.json}, which the Maven build copies from {@code frontend/public/data/}.
 */
@Component
class AreaData {

  /** Keep in step with the frontend's {@code AREA_COUNTRIES}. */
  private static final List<String> COUNTRIES = List.of("no", "us");

  private final Map<String, Set<String>> idsByCountry = new LinkedHashMap<>();

  AreaData() {
    for (String country : COUNTRIES) idsByCountry.put(country, read(country));
  }

  /** The country's counties or states; none for a country the game doesn't have. */
  Set<String> idsOf(String country) {
    return idsByCountry.getOrDefault(country, Set.of());
  }

  private static Set<String> read(String country) {
    String resource = "data/areas/" + country + ".json";
    try (InputStream in = new ClassPathResource(resource).getInputStream()) {
      Set<String> ids = new LinkedHashSet<>();
      for (JsonNode place : JsonMapper.builder().build().readTree(in).get("places")) {
        ids.add(place.get("id").asString());
      }
      if (ids.isEmpty()) throw new IllegalStateException(resource + " has no places");
      return Set.copyOf(ids);
    } catch (IOException e) {
      throw new UncheckedIOException(
          "Could not read " + resource + "; the Maven build copies it from frontend/public/data",
          e);
    }
  }
}
