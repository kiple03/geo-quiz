package io.github.kiple03.geoquiz.voyage;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Tells the owner in time when the voyage needs new days (ADR 0068): in the log, and by a Better
 * Stack heartbeat (ADR 0035), which mails them when it hears that something is wrong, or nothing at
 * all. So it also covers days that never got to the server.
 */
@Component
class VoyageWatch {

  private static final Logger log = LoggerFactory.getLogger(VoyageWatch.class);
  private static final Duration TIMEOUT = Duration.ofSeconds(10);

  private final VoyagePacks packs;
  private final String heartbeatUrl;
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(TIMEOUT).build();
  private Optional<String> logged = Optional.empty();

  VoyageWatch(VoyagePacks packs, VoyageProperties properties) {
    this.packs = packs;
    this.heartbeatUrl = properties.heartbeatUrl();
  }

  @Scheduled(initialDelay = 1, fixedDelay = 60, timeUnit = TimeUnit.MINUTES)
  void check() {
    Optional<String> trouble = packs.trouble();
    // Once, not every hour.
    if (!trouble.equals(logged)) trouble.ifPresent(log::warn);
    logged = trouble;
    if (!heartbeatUrl.isEmpty()) call(heartbeatUrl + (trouble.isPresent() ? "/fail" : ""));
  }

  private void call(String url) {
    try {
      HttpRequest request = HttpRequest.newBuilder(URI.create(url)).timeout(TIMEOUT).build();
      int status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
      if (status >= 300) log.warn("Couldn't tell Better Stack about the voyage: {}", status);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    } catch (IOException | IllegalArgumentException e) {
      // Without the message: it can have the URL.
      log.warn("Couldn't tell Better Stack about the voyage: {}", e.getClass().getSimpleName());
    }
  }
}
