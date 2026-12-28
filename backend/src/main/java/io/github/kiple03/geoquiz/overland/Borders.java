package io.github.kiple03.geoquiz.overland;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.OptionalInt;
import java.util.Set;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Which countries border each other by land (ADR 0080), from the generated {@code countries.json}.
 * Keep the rule in step with the frontend's {@code routes.ts}.
 */
@Component
class Borders {

  private static final String RESOURCE = "data/countries.json";

  /** They meet only at Ceuta and Melilla. */
  private static final Set<String> NOT_NEIGHBOURS = Set.of("ESP", "MAR");

  private final Map<String, Set<String>> byId = new HashMap<>();

  Borders() {
    try (InputStream in = new ClassPathResource(RESOURCE).getInputStream()) {
      JsonNode countries = JsonMapper.builder().build().readTree(in);
      for (JsonNode country : countries) {
        if (country.get("isCountry").asBoolean()) {
          byId.put(country.get("id").asString(), new HashSet<>());
        }
      }
      for (JsonNode country : countries) {
        String id = country.get("id").asString();
        JsonNode borders = country.get("borders");
        if (!byId.containsKey(id) || borders == null) continue;
        for (JsonNode border : borders) {
          String other = border.asString();
          if (!byId.containsKey(other)) continue;
          if (NOT_NEIGHBOURS.contains(id) && NOT_NEIGHBOURS.contains(other)) continue;
          byId.get(id).add(other);
          byId.get(other).add(id);
        }
      }
    } catch (IOException e) {
      throw new UncheckedIOException(
          "Could not read " + RESOURCE + "; the Maven build copies it from frontend/public/data",
          e);
    }
  }

  /** Whether it is a country; an island is one too, without neighbours. */
  boolean isCountry(String id) {
    return byId.containsKey(id);
  }

  Set<String> of(String id) {
    return byId.get(id);
  }

  /** How many countries a shortest route has between its ends; empty if there is no way by land. */
  OptionalInt between(String from, String to) {
    return between(from, to, byId.keySet());
  }

  /** The same, going only through {@code allowed}. */
  OptionalInt between(String from, String to, Set<String> allowed) {
    Map<String, Integer> steps = new HashMap<>(Map.of(from, 0));
    Deque<String> queue = new ArrayDeque<>(Set.of(from));
    while (!queue.isEmpty()) {
      String at = queue.remove();
      if (at.equals(to)) return OptionalInt.of(steps.get(at) - 1);
      for (String next : byId.get(at)) {
        if (!allowed.contains(next) || steps.containsKey(next)) continue;
        steps.put(next, steps.get(at) + 1);
        queue.add(next);
      }
    }
    return OptionalInt.empty();
  }
}
