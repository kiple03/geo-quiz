package io.github.kiple03.geoquiz.round;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

/** The Maven build copies the generated countries.json onto the classpath (ADR 0012). */
class CountryDataTests {

  private final CountryData countries = new CountryData();

  @Test
  void readsTheGeneratedCountryData() {
    assertThat(countries.size()).isGreaterThan(200);
    assertThat(countries.regionOf("FRA")).hasValue("Europe");
    assertThat(countries.regionOf("KEN")).hasValue("Africa");
    assertThat(countries.exists("XXX")).isFalse();
  }

  /** Territories, and the three places counted as countries though not independent (ADR 0027). */
  @Test
  void knowsWhichPlacesAreTerritories() {
    assertThat(countries.isTerritory("GRL")).isTrue();
    assertThat(countries.isTerritory("FRA")).isFalse();
    assertThat(countries.isTerritory("PSE")).isFalse();
    assertThat(countries.isTerritory("TWN")).isFalse();
    assertThat(countries.isTerritory("UNK")).isFalse();
  }

  /** Every menu region keeps a board either way: at least 10 places to ask (ADR 0014, 0027). */
  @Test
  void everyMenuRegionHasEnoughPlacesWithOrWithoutTerritories() {
    assertThat(countries.countIn("Oceania", false)).isEqualTo(14);
    assertThat(countries.countIn("Oceania", true)).isEqualTo(24);
    for (String region : List.of("Africa", "Americas", "Asia", "Europe", "Oceania")) {
      assertThat(countries.countIn(region, false)).as(region).isGreaterThanOrEqualTo(10);
    }
  }

  /** The regions the frontend menu offers (game/regions.ts) must all be known here. */
  @Test
  void knowsTheMenuRegions() {
    assertThat(countries.regions()).contains("Africa", "Americas", "Asia", "Europe", "Oceania");
  }
}
