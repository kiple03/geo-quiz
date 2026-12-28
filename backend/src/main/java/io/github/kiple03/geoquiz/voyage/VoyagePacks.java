package io.github.kiple03.geoquiz.voyage;

import io.github.kiple03.geoquiz.round.CountryData;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * The voyage in use, read from its folder (ADR 0068). New days are put there while the site runs:
 * the file is read again when it changes. One that can't be used is only logged, and the voyage
 * stays as it was.
 */
@Component
@EnableConfigurationProperties(VoyageProperties.class)
class VoyagePacks {

  /** The day changes at midnight here, for everyone. */
  static final ZoneId ZONE = ZoneId.of("Europe/Oslo");

  /** Fewer finished days ahead than this is worth a warning. */
  static final int DAYS_AHEAD = 30;

  private static final Logger log = LoggerFactory.getLogger(VoyagePacks.class);

  /**
   * @param firstDays when each picture may first be seen; the departure's: always
   */
  private record Loaded(
      VoyagePack pack, Path pictures, Map<String, LocalDate> firstDays, boolean toTryOut) {}

  private final Path file;
  private final boolean mayTryOut;
  private final CountryData countries;
  private final Clock clock;
  private volatile Loaded loaded;
  private FileTime readAt;
  private boolean broken;

  /** What was wrong when it was last read, as logged. */
  private String reported;

  VoyagePacks(VoyageProperties properties, CountryData countries, Clock clock) {
    this.file = properties.dir().isEmpty() ? null : Path.of(properties.dir(), "voyage.json");
    this.mayTryOut = properties.tryOut();
    this.countries = countries;
    this.clock = clock;
    reload();
  }

  LocalDate today() {
    return LocalDate.ofInstant(clock.instant(), ZONE);
  }

  /** Empty when the site has no voyage. */
  Optional<VoyagePack> current() {
    return Optional.ofNullable(loaded).map(Loaded::pack);
  }

  /**
   * A picture's file; empty for one that isn't the voyage's, or belongs to a day still to come. One
   * of today's is given to anyone who asks: its name is only told once their round is done, and
   * can't be guessed (docs/voyage.md).
   */
  Optional<Path> picture(String name) {
    Loaded now = loaded;
    if (now == null) return Optional.empty();
    LocalDate firstDay = now.firstDays().get(name);
    if (firstDay == null || firstDay.isAfter(today())) return Optional.empty();
    return Optional.of(now.pictures().resolve(name));
  }

  @Scheduled(initialDelay = 1, fixedDelay = 1, timeUnit = TimeUnit.MINUTES)
  synchronized void reload() {
    // Not there (yet): the site has no voyage, or keeps the one it has.
    if (file == null || Files.notExists(file)) return;
    try {
      FileTime changed = Files.getLastModifiedTime(file);
      boolean isNew = !changed.equals(readAt);
      // A broken one is tried again: what it lacked may be a picture, which doesn't change the
      // file.
      if (!isNew && !broken && !isTriedOutBefore()) return;
      if (isNew) reported = null;
      readAt = changed;
      broken = true;
      loaded = read();
      broken = false;
      log.info("Loaded a voyage of {} days", loaded.pack().days().size());
    } catch (IOException | RuntimeException e) {
      // The message of a parsing error can quote the file, with countries still to come.
      String problem =
          e instanceof IllegalArgumentException ? e.getMessage() : e.getClass().getSimpleName();
      // Once, not every minute.
      if (problem.equals(reported)) return;
      reported = problem;
      log.error(
          "Could not load the voyage{}: {}",
          loaded == null ? "" : ", keeping the one before",
          problem);
    }
  }

  /** A voyage to try out ended yesterday: read again, it ends today. */
  private boolean isTriedOutBefore() {
    Loaded now = loaded;
    return now != null && now.toTryOut() && now.pack().indexOf(today()) >= now.pack().days().size();
  }

  /** What the owner has to do something about, in words without anything of the days to come. */
  synchronized Optional<String> trouble() {
    VoyagePack pack = current().orElse(null);
    if (pack == null) return Optional.of("There is no voyage");
    if (broken) return Optional.of("The newest voyage.json can't be used");
    if (pack.days().size() == pack.length()) return Optional.empty();
    int ahead = pack.days().size() - 1 - pack.indexOf(today());
    return ahead >= DAYS_AHEAD
        ? Optional.empty()
        : Optional.of("The voyage has only %d more days".formatted(Math.max(0, ahead)));
  }

  private Loaded read() throws IOException {
    VoyagePack read =
        JsonMapper.builder().build().readValue(Files.readAllBytes(file), VoyagePack.class);
    // Only a voyage to try out may have them elsewhere.
    Path pictures =
        file.resolveSibling(mayTryOut && read.pictures() != null ? read.pictures() : "pictures")
            .normalize();
    // The hosted site refuses one that lost its start: every day would open at once.
    boolean toTryOut = mayTryOut && read.start() == null && read.days() != null;
    VoyagePack pack =
        toTryOut
            ? new VoyagePack(
                today().minusDays(read.days().size() - 1L),
                read.length(),
                read.pictures(),
                read.departure(),
                read.days())
            : read;
    pack.check(countries, name -> Files.isRegularFile(pictures.resolve(name)));
    if (!toTryOut) pack.checkComplete();

    Map<String, LocalDate> firstDays = new HashMap<>();
    Stream.of(pack.departure().picture(), pack.departure().ink())
        .filter(Objects::nonNull)
        .forEach(picture -> firstDays.put(picture.file(), LocalDate.MIN));
    for (int i = 0; i < pack.days().size(); i++) {
      LocalDate date = pack.start().plusDays(i);
      VoyagePack.picturesOf(pack.days().get(i)).forEach(name -> firstDays.putIfAbsent(name, date));
    }
    return new Loaded(pack, pictures, Map.copyOf(firstDays), toTryOut);
  }
}
