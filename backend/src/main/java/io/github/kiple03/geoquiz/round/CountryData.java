package io.github.kiple03.geoquiz.round;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.Collections;
import java.util.HashSet;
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
 * 0012). The Maven build copies it from {@code frontend/public/data/}. Only the id, the region and
 * whether it is a country or a territory ({@code isCountry}, ADR 0027) are kept: enough to check a
 * saved round.
 */
@Component
public class CountryData {

  static final String RESOURCE = "data/countries.json";

  /** Country id to its region, e.g. {@code FRA → Europe}. */
  private final Map<String, String> regionById;

  private final Set<String> regions;

  /** The ids of the places that are territories, not countries (ADR 0027). */
  private final Set<String> territories;

  @Autowired
  public CountryData() {
    this(read());
  }

  private CountryData(Read read) {
    this(read.regionById(), read.territories());
  }

  /** For tests: a hand-picked set of countries, none of them a territory. */
  CountryData(Map<String, String> regionById) {
    this(regionById, Set.of());
  }

  /** For tests: a hand-picked set of places, some of them territories. */
  CountryData(Map<String, String> regionById, Set<String> territories) {
    this.regionById = Collections.unmodifiableMap(new LinkedHashMap<>(regionById));
    this.regions = Set.copyOf(regionById.values());
    this.territories = Set.copyOf(territories);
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

  /** Whether the place is a territory, asked only in a round with territories (ADR 0027). */
  public boolean isTerritory(String id) {
    return territories.contains(id);
  }

  /**
   * How many places a round on this region asks about: countries only, or territories too (ADR
   * 0027); 0 for an unknown region.
   */
  public int countIn(String region, boolean withTerritories) {
    return (int)
        regionById.entrySet().stream()
            .filter(e -> region.equals(e.getValue()))
            .filter(e -> withTerritories || !territories.contains(e.getKey()))
            .count();
  }

  public int size() {
    return regionById.size();
  }

  private record Read(Map<String, String> regionById, Set<String> territories) {}

  private static Read read() {
    try (InputStream in = new ClassPathResource(RESOURCE).getInputStream()) {
      JsonNode countries = JsonMapper.builder().build().readTree(in);
      Map<String, String> regions = new LinkedHashMap<>();
      Set<String> territories = new HashSet<>();
      for (JsonNode country : countries) {
        String id = country.get("id").asString();
        regions.put(id, country.get("region").asString());
        JsonNode isCountry = country.get("isCountry");
        if (isCountry == null || !isCountry.isBoolean()) {
          throw new IllegalStateException(RESOURCE + ": " + id + " has no isCountry");
        }
        if (!isCountry.asBoolean()) territories.add(id);
      }
      if (regions.isEmpty()) {
        throw new IllegalStateException(RESOURCE + " has no countries");
      }
      return new Read(regions, territories);
    } catch (IOException e) {
      throw new UncheckedIOException(
          "Could not read " + RESOURCE + "; the Maven build copies it from frontend/public/data",
          e);
    }
  }
}
