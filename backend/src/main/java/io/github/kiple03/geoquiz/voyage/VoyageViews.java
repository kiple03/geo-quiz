package io.github.kiple03.geoquiz.voyage;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.github.kiple03.geoquiz.round.AnswerRequest;
import io.github.kiple03.geoquiz.voyage.VoyagePack.Dock;
import io.github.kiple03.geoquiz.voyage.VoyagePack.Places;
import io.github.kiple03.geoquiz.voyage.VoyagePack.Question;
import io.github.kiple03.geoquiz.voyage.VoyagePack.Tunnel;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * Request and response bodies of the voyage (ADR 0068), as {@code frontend/src/data/voyage.ts}
 * reads them. Places are in pixels of the painting the player sees, from its left end.
 */
final class VoyageViews {

  private VoyageViews() {}

  /** A piece of the painting; {@code url} is this API's. */
  record PictureView(String url, int from, int width) {}

  record StampView(String url, double width, List<List<Double>> outline) {}

  /**
   * A day behind the player.
   *
   * @param ink only for a missed day
   * @param veil the mist before it, over the crew; null for none, and for a missed day, whose ink
   *     has it
   * @param dayOff missed, but saved by a day off
   * @param early missed, but the player hadn't joined yet
   */
  record DayView(
      LocalDate date,
      String countryId,
      String name,
      int from,
      PictureView picture,
      PictureView ink,
      PictureView veil,
      boolean missed,
      boolean dayOff,
      boolean early,
      StampView stamp) {}

  /** A day's balloon, train or other craft; the addresses are this API's. */
  @JsonInclude(JsonInclude.Include.NON_NULL)
  record CraftView(String kind, String url, String crewUrl, Tunnel tunnel, PictureView reef) {}

  record PackView(CraftView craft, int from, int to) {}

  /**
   * A place with a ride, or with the crew on foot.
   *
   * @param ride null on foot, and sent as null: the page tells the two apart by it. Also null with
   *     a craft, so that a page from before there were any lets the crew walk (ADR 0086).
   */
  record StopView(
      String ride, @JsonInclude(JsonInclude.Include.NON_NULL) CraftView craft, int at) {}

  /** A part of the way; {@code ride} as in {@link StopView}. */
  record StretchView(
      String ride,
      @JsonInclude(JsonInclude.Include.NON_NULL) CraftView craft,
      int from,
      int to,
      @JsonInclude(JsonInclude.Include.NON_NULL) Integer aboard,
      @JsonInclude(JsonInclude.Include.NON_NULL) Integer ashore,
      @JsonInclude(JsonInclude.Include.NON_NULL) Integer pace,
      @JsonInclude(JsonInclude.Include.NON_NULL) List<PackView> pack) {}

  record DangerView(String kind, int from, PictureView dark, Integer water) {}

  /**
   * A place on the day's board.
   *
   * @param username null for the logged-out player who just finished
   */
  record Entry(int rank, String username, int score, long durationMs, boolean you) {}

  record AnswerView(String modeId, String targetId, boolean correct) {}

  /** What finishing the round gives; until then nothing tells the day's country. */
  record ArrivalView(
      DayView day,
      List<StretchView> way,
      List<Dock> docks,
      @JsonInclude(JsonInclude.Include.NON_NULL) PictureView front,
      @JsonInclude(JsonInclude.Include.NON_NULL) List<List<Integer>> ground,
      int mist,
      Integer view,
      int daysOff,
      List<AnswerView> answers,
      int score,
      long durationMs,
      int streak,
      String scene,
      Places places) {}

  /**
   * The voyage on one day, as one player sees it.
   *
   * @param date the day it is about: today, or yesterday right after a round finished past midnight
   * @param start the voyage's first day
   * @param length how many days it has
   * @param before what the first day sets out from
   * @param beforeInk the same in ink lines, for a player who missed that day; else null
   * @param days the days behind the player, from {@code start} on, also those before they joined
   * @param streak days in a row, this one not counted
   * @param dayOffUsed whether a day off saved the day before this one
   * @param nextAt when the day after {@code date} begins; past in a view about yesterday
   */
  record VoyageView(
      LocalDate date,
      LocalDate start,
      int length,
      List<PictureView> before,
      PictureView beforeInk,
      List<DayView> days,
      int streak,
      StopView rest,
      List<StopView> left,
      int mist,
      DangerView danger,
      int daysOff,
      boolean dayOffUsed,
      List<Entry> board,
      ArrivalView arrival,
      Instant nextAt) {}

  /**
   * The day's round.
   *
   * @param until when it can be finished at the latest
   */
  @JsonInclude(JsonInclude.Include.NON_NULL)
  record RoundView(LocalDate date, Instant until, List<Question> questions) {}

  /** A finished round, its answers in the order asked. No score: the server works it out. */
  record FinishRequest(
      @NotNull LocalDate date,
      @NotNull Instant startedAt,
      @NotNull Instant finishedAt,
      @NotNull @Size(min = VoyagePack.QUESTIONS, max = VoyagePack.QUESTIONS)
          List<@NotNull @Valid AnswerRequest> answers) {}
}
