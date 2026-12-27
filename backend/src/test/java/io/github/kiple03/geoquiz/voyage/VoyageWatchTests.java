package io.github.kiple03.geoquiz.voyage;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import io.github.kiple03.geoquiz.round.CountryData;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** The heartbeat that says whether the voyage needs new days (ADR 0068). */
class VoyageWatchTests {

  private static final Instant NOW = Instant.parse("2027-01-05T11:00:00Z");

  @TempDir private Path dir;

  private final List<String> calls = new CopyOnWriteArrayList<>();
  private HttpServer betterStack;

  @BeforeEach
  void start() throws IOException {
    betterStack = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
    betterStack.createContext(
        "/",
        exchange -> {
          calls.add(exchange.getRequestURI().getPath());
          exchange.sendResponseHeaders(200, -1);
          exchange.close();
        });
    betterStack.start();
  }

  @AfterEach
  void stop() {
    betterStack.stop(0);
  }

  private String url() {
    return "http://127.0.0.1:" + betterStack.getAddress().getPort() + "/beat";
  }

  private VoyageProperties properties() {
    return new VoyageProperties(dir.toString(), url(), false);
  }

  private VoyagePacks packs() {
    return new VoyagePacks(properties(), new CountryData(), Clock.fixed(NOW, ZoneOffset.UTC));
  }

  /** All its days are there, so it needs no more. */
  private Map<String, Object> completeVoyage() {
    Map<String, Object> voyage = TestVoyage.json();
    voyage.put("length", ((List<?>) voyage.get("days")).size());
    return voyage;
  }

  @Test
  void saysAllIsWellWhenNoDaysAreMissing() throws IOException {
    TestVoyage.write(dir, completeVoyage());
    new VoyageWatch(packs(), properties()).check();
    assertThat(calls).containsExactly("/beat");
  }

  @Test
  void failsWhenTheDaysRunOut() throws IOException {
    TestVoyage.write(dir, TestVoyage.json());
    new VoyageWatch(packs(), properties()).check();
    assertThat(calls).containsExactly("/beat/fail");
  }

  @Test
  void failsWithoutAVoyage() {
    new VoyageWatch(packs(), properties()).check();
    assertThat(calls).containsExactly("/beat/fail");
  }

  @Test
  void failsWhileTheNewestFileCannotBeUsed() throws IOException {
    TestVoyage.write(dir, completeVoyage());
    VoyagePacks packs = packs();
    VoyageWatch watch = new VoyageWatch(packs, properties());
    Path file = dir.resolve("voyage.json");

    Files.writeString(file, "{");
    Files.setLastModifiedTime(file, FileTime.from(NOW.plusSeconds(1)));
    packs.reload();
    watch.check();

    TestVoyage.write(dir, completeVoyage());
    Files.setLastModifiedTime(file, FileTime.from(NOW.plusSeconds(2)));
    packs.reload();
    watch.check();
    assertThat(calls).containsExactly("/beat/fail", "/beat");
  }

  @Test
  void survivesAHeartbeatThatCannotBeReached() {
    betterStack.stop(0);
    new VoyageWatch(packs(), properties()).check();
    new VoyageWatch(packs(), new VoyageProperties(dir.toString(), "not a url", false)).check();
    new VoyageWatch(packs(), new VoyageProperties(dir.toString(), "", false)).check();
    assertThat(calls).isEmpty();
  }
}
