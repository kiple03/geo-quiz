package io.github.kiple03.geoquiz.mail;

import java.net.URI;
import java.util.Objects;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Mail settings (ADR 0017), from {@code geoquiz.mail.*}: the sender, and the site's address that
 * starts every link in a mail. The SMTP server itself is {@code spring.mail.*}.
 *
 * @param from e.g. {@code Paper Globe <no-reply@example.org>}
 * @param siteUrl e.g. {@code https://example.org}; never taken from a request's Host header, which
 *     a client can set
 */
@ConfigurationProperties("geoquiz.mail")
public record MailProperties(String from, String siteUrl) {

  public MailProperties {
    Objects.requireNonNull(from, "geoquiz.mail.from is not set");
    Objects.requireNonNull(siteUrl, "geoquiz.mail.site-url is not set");
    URI uri = URI.create(siteUrl);
    if (!("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()))
        || uri.getHost() == null
        || uri.getQuery() != null
        || uri.getFragment() != null) {
      throw new IllegalArgumentException(
          "geoquiz.mail.site-url must be an http(s) address like https://example.org");
    }
    while (siteUrl.endsWith("/")) siteUrl = siteUrl.substring(0, siteUrl.length() - 1);
  }

  /** The site's address followed by {@code path}, which starts with "/". */
  public String link(String path) {
    return siteUrl + path;
  }
}
