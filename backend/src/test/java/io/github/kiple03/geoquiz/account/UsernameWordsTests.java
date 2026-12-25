package io.github.kiple03.geoquiz.account;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Which words a username may not have, and that names and places still pass. */
class UsernameWordsTests {

  @ParameterizedTest
  @ValueSource(
      strings = {
        "nigger",
        "xNiGGeRx",
        "n1gger",
        "nig-ger",
        "niggger",
        "Hitler88",
        "heil_hitler",
        "fuck",
        "fuuuck_you",
        "TheCunt",
        "the_cunt",
        "cunt99",
        "c-u-n-t",
        "nazis",
        "fitte",
        "stor_kuk",
        "Kuk69",
        "kills_niggers",
        "TheseNiggers",
        "n1gg3r",
        "nigga44444",
        "nazi1994",
        "StorPikk",
        "pakkis",
        "neger",
        "voldtektsmann"
      })
  void refusesClearCases(String name) {
    assertThat(UsernameWords.isIn(name)).isTrue();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "Marius",
        "MinKuk",
        "Martin1994",
        "Ana1950",
        "Maria_Ana1987",
        "Naz1981",
        "john_1964",
        "Tom_7175",
        "niggardly",
        "JohnWhitler",
        "Sung-Kuk",
        "Niger",
        "Nigerian",
        "Scunthorpe",
        "Hancock",
        "Therapist",
        "Grape",
        "Nazir",
        "Shore",
        "Thorensen",
        "slutt",
        "TheSlutt",
        "fagott",
        "Analyst",
        "Document",
        "Whittler",
        "snigger",
        "WhoReally",
        "damn",
        "faen",
        "shit",
        "1488",
        "a_b-c",
        "___"
      })
  void letsOtherNamesPass(String name) {
    assertThat(UsernameWords.isIn(name)).isFalse();
  }

  @Test
  void letsEveryPlaceInTheGamePass() throws IOException {
    List<String> names = new ArrayList<>();
    try (InputStream file = getClass().getResourceAsStream("/data/countries.json")) {
      collect(JsonMapper.shared().readTree(file), names);
    }
    assertThat(names).hasSizeGreaterThan(500).noneMatch(UsernameRules::isRefused);
  }

  /** Every text in the file, written as a username could be. */
  private static void collect(JsonNode node, List<String> names) {
    if (node.isString()) {
      names.add(
          Normalizer.normalize(node.stringValue(), Normalizer.Form.NFKD)
              .replaceAll("[^A-Za-z0-9_-]", ""));
    }
    node.forEach(child -> collect(child, names));
  }
}
