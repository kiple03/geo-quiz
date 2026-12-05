package io.github.kiple03.geoquiz.mail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class MailPropertiesTests {

  @Test
  void linksStartWithTheSiteUrlWithoutADoubleSlash() {
    MailProperties properties = new MailProperties("x@example.org", "https://example.org/");

    assertThat(properties.link("/reset-password#token=abc"))
        .isEqualTo("https://example.org/reset-password#token=abc");
  }

  @ParameterizedTest
  @ValueSource(
      strings = {"example.org", "ftp://example.org", "https://", "https://example.org/?a=b", "/x"})
  void aSiteUrlMustBeAnHttpAddress(String siteUrl) {
    assertThatThrownBy(() -> new MailProperties("x@example.org", siteUrl))
        .isInstanceOf(IllegalArgumentException.class);
  }
}
