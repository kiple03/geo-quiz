package io.github.kiple03.geoquiz.city;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** The cities of Find the city (ADR 0078), from the generated {@code cities.json}. */
@Component
class CityData {

  private static final String RESOURCE = "data/cities.json";

  /**
   * @param country the id of the country it is in
   * @param radius how large it is, km
   */
  record City(String country, double lon, double lat, double radius) {}

  private final Map<String, City> byName = new HashMap<>();

  CityData() {
    try (InputStream in = new ClassPathResource(RESOURCE).getInputStream()) {
      for (JsonNode city : JsonMapper.builder().build().readTree(in)) {
        JsonNode at = city.get("at");
        byName.put(
            city.get("name").asString(),
            new City(
                city.get("country").asString(),
                at.get(0).doubleValue(),
                at.get(1).doubleValue(),
                city.get("radius").doubleValue()));
      }
    } catch (IOException e) {
      throw new UncheckedIOException(
          "Could not read " + RESOURCE + "; the Maven build copies it from frontend/public/data",
          e);
    }
  }

  Optional<City> find(String name) {
    return Optional.ofNullable(byName.get(name));
  }
}
