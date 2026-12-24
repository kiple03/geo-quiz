package io.github.kiple03.geoquiz.account;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** Names nobody can register (ADR 0065). */
class UsernameRulesTests {

  @ParameterizedTest
  @ValueSource(
      strings = {
        "admin",
        "ADMIN",
        "_Ad-min_",
        "admin2026",
        "adm1n",
        "Moderator",
        "PaperGlobe",
        "Paper_Gl0be-Team",
        "geo-quiz",
        "PaperGlob3",
        "Paperg1obe",
        "0fficia1",
        "moderat0r99",
        "Admin-Team",
        "the_admin",
        "TheAdmin",
        "admins",
        "Moderators",
        "1admin",
        "officia12",
        "s7aff",
        "geoqui2",
        "Root",
        "system1",
        "Paper-Globe-2",
        "paperglobeadmin"
      })
  void namesOfTheSiteAndItsPeopleAreReserved(String name) {
    assertThat(UsernameRules.isReserved(name)).isTrue();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "Marius",
        "Badminton",
        "Modesty",
        "Rooted",
        "globe",
        "GeoFan",
        "123",
        "---",
        "Badmin",
        "Modern-Art",
        "SupportiveSue",
        "7",
        "a1b2",
        "root-beer",
        "RootBeer",
        "beer",
        "PaperGlobe-Fan",
        "paperglobelover",
        "GeoQuizKing",
        "PaperGlobeGo",
        "Solar_System"
      })
  void otherNamesAreNot(String name) {
    assertThat(UsernameRules.isReserved(name)).isFalse();
  }
}
