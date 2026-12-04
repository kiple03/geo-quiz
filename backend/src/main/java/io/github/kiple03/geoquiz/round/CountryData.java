package io.github.kiple03.geoquiz.round;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The countries the quiz asks about, read from the generated {@code countries.json} (ADR 0001,
 * 0012). The Maven build copies it from {@code frontend/public/data/}. Only the id and region are
 * kept: enough to check a saved round.
 */
@Component
public class CountryData {

  static final String RESOURCE = "data/countries.json";

  /** Country id to its region, e.g. {@code FRA → Europe}. */
  private final Map<String, String> regionById;

  private final Set<String> regions;

  @Autowired
  public CountryData() {
    this(readRegions());
  }

  /** For tests: a hand-picked set of countries. */
  CountryData(Map<String, String> regionById) {
    this.regionById = Collections.unmodifiableMap(new LinkedHashMap<>(regionById));
    this.regions = Set.copyOf(regionById.values());
  }

  public boolean exists(String id) {
    return regionById.containsKey(id);
  }

  public Optional<String> regionOf(String id) {
    return Optional.ofNullable(regionById.get(id));
  }

  /** Every {@code Country.region} value, e.g. "Europe". */
  public Set<String> regions() {
    return regions;
  }

  /** How many countries are in a region; 0 for an unknown one. */
  public int countIn(String region) {
    return (int) regionById.values().stream().filter(region::equals).count();
  }

  public int size() {
    return regionById.size();
  }

  private static Map<String, String> readRegions() {
    try (InputStream in = new ClassPathResource(RESOURCE).getInputStream()) {
      JsonNode countries = JsonMapper.builder().build().readTree(in);
      Map<String, String> regions = new LinkedHashMap<>();
      for (JsonNode country : countries) {
        regions.put(country.get("id").asString(), country.get("region").asString());
      }
      if (regions.isEmpty()) {
        throw new IllegalStateException(RESOURCE + " has no countries");
      }
      return regions;
    } catch (IOException e) {
      throw new UncheckedIOException(
          "Could not read " + RESOURCE + "; the Maven build copies it from frontend/public/data",
          e);
    }
  }
}
