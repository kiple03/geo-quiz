package io.github.kiple03.geoquiz.round;

import static org.assertj.core.api.Assertions.assertThat;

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

  /** The regions the frontend menu offers (game/regions.ts) must all be known here. */
  @Test
  void knowsTheMenuRegions() {
    assertThat(countries.regions()).contains("Africa", "Americas", "Asia", "Europe", "Oceania");
  }
}
