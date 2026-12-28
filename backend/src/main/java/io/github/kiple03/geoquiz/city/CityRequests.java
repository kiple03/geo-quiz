package io.github.kiple03.geoquiz.city;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

/** What the API of Find the city (ADR 0078) takes and answers. */
final class CityRequests {

  private CityRequests() {}

  /**
   * A finished round.
   *
   * @param region null for the whole world
   */
  record SaveCityRoundRequest(
      String region,
      @NotNull String level,
      @NotNull @Size(min = CityService.CITIES, max = CityService.CITIES)
          List<@NotNull @Valid AskedCity> cities) {}

  record AskedCity(
      @NotNull String name,
      @NotNull @Size(min = 1, max = CityService.TRIES) List<@NotNull @Valid Guess> guesses) {}

  /** Where the marker was. The map goes on past 180° (ADR 0043). */
  record Guess(
      @DecimalMin("-540") @DecimalMax("540") double lon,
      @DecimalMin("-90") @DecimalMax("90") double lat) {}

  /**
   * @param region null for the whole world
   * @param tries the guesses made, all cities together
   * @param km how far off the last guess for each city was, added up
   */
  record CityBest(String region, String level, int found, int tries, int km, Instant savedAt) {}

  record CityBestsResponse(List<CityBest> bests) {}
}
