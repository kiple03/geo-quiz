package io.github.kiple03.geoquiz.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.kiple03.geoquiz.TestcontainersConfiguration;
import io.github.kiple03.geoquiz.account.EmailFixtures;
import io.github.kiple03.geoquiz.account.PasswordResetService;
import io.github.kiple03.geoquiz.auth.BrowserClient;
import io.github.kiple03.geoquiz.auth.BrowserClient.Credentials;
import io.github.kiple03.geoquiz.auth.BrowserClient.Response;
import io.github.kiple03.geoquiz.mail.RecordingMailer;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

/**
 * The rate limits (ADR 0015, 0017) end to end over HTTP, with small capacities. Every request comes
 * from 127.0.0.1, so each test starts from full buckets.
 */
@SpringBootTest(
    webEnvironment = WebEnvironment.RANDOM_PORT,
    properties = {
      "geoquiz.rate-limits.auth-address.capacity=6",
      "geoquiz.rate-limits.login-account.capacity=3",
      "geoquiz.rate-limits.registration.capacity=2",
      "geoquiz.rate-limits.leaderboards.capacity=2",
      "geoquiz.rate-limits.players.capacity=2",
      "geoquiz.rate-limits.progress.capacity=2",
      "geoquiz.rate-limits.saving-rounds.capacity=2",
      "geoquiz.rate-limits.reset-address.capacity=4",
      "geoquiz.rate-limits.reset-mail.capacity=2",
      "geoquiz.rate-limits.reset-mail-account.capacity=3",
      "geoquiz.rate-limits.confirmation-mail.capacity=2",
      "geoquiz.rate-limits.confirmation-recipient.capacity=3",
      "geoquiz.rate-limits.password-changes.capacity=2",
      "geoquiz.rate-limits.password-checks.capacity=5"
    })
@Import(TestcontainersConfiguration.class)
class RateLimitApiTests {

  private static final String PASSWORD = "correct horse";

  @LocalServerPort private int port;
  @Autowired private RateLimits limits;
  @Autowired private RecordingMailer mailer;
  @Autowired private PasswordResetService resets;

  @BeforeEach
  void fullBuckets() {
    limits.reset();
  }

  private static String uniqueName() {
    return "l" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
  }

  private BrowserClient browser() {
    BrowserClient browser = new BrowserClient(port);
    browser.get("/api/session"); // the CSRF cookie
    return browser;
  }

  /** Registers a player, then forgets the registration's token. */
  private String registered() {
    String name = uniqueName();
    browser().register(name, PASSWORD);
    limits.reset();
    return name;
  }

  private Response logIn(String username, String password) {
    return browser().post("/api/auth/login", new Credentials(username, password));
  }

  private static void assertRefused(Response response) {
    assertThat(response.status()).isEqualTo(429);
    assertThat(response.raw().headers().firstValue("Content-Type").orElseThrow())
        .startsWith("application/problem+json");
    long retryAfter =
        Long.parseLong(response.raw().headers().firstValue("Retry-After").orElseThrow());
    assertThat(retryAfter).isPositive();
    assertThat(response.json().get("detail").asString()).startsWith("Too many requests. Wait ");
  }

  @Test
  void failedLoginsForOneAccountAreLimitedEvenWithTheRightPassword() {
    String name = registered();
    for (int i = 0; i < 3; i++) assertThat(logIn(name, "wrong password").status()).isEqualTo(401);

    assertRefused(logIn(name, PASSWORD));
    // The username ignores case, and so does its limit.
    assertRefused(logIn(name.toUpperCase(), PASSWORD));
  }

  @Test
  void wrongPasswordsWhenDeletingTheAccountCountAsFailedLogins() {
    String name = uniqueName();
    BrowserClient player = browser();
    player.register(name, PASSWORD);
    limits.reset();
    assertThat(logIn(name, "wrong password").status()).isEqualTo(401);
    for (int i = 0; i < 2; i++) {
      Response wrong = player.post("/api/account/delete", Map.of("password", "wrong password"));
      assertThat(wrong.status()).isEqualTo(400);
    }

    assertRefused(player.post("/api/account/delete", Map.of("password", PASSWORD)));
    assertRefused(logIn(name, PASSWORD));
  }

  @Test
  void spellingsOutsideTheAccountRulesAreRefusedWithoutABucket() {
    // PostgreSQL's lower() (in the test image's en_US.utf8 locale) folds "İ" (U+0130) to "i",
    // while Java lower-cases it to "i" + U+0307: without the check, a fresh bucket that still
    // reached the account.
    String name = "li" + uniqueName();
    browser().register(name, PASSWORD);
    limits.reset();
    for (int i = 0; i < 3; i++) assertThat(logIn(name, "wrong password").status()).isEqualTo(401);

    Response folded = logIn(name.replace('i', 'İ'), PASSWORD);

    // Not a fresh bucket for the same account: no account can have that name.
    assertThat(folded.status()).isEqualTo(401);
    assertThat(folded.json().get("detail").asString()).isEqualTo("Wrong username or password.");
    assertRefused(logIn(name, PASSWORD));
  }

  @Test
  void successfulLoginsDoNotCountAgainstTheAccount() {
    String name = registered();

    for (int i = 0; i < 5; i++) assertThat(logIn(name, PASSWORD).status()).isEqualTo(200);
  }

  @Test
  void unknownUsernamesAreLimitedLikeAccounts() {
    String name = uniqueName();
    for (int i = 0; i < 3; i++) assertThat(logIn(name, PASSWORD).status()).isEqualTo(401);

    assertRefused(logIn(name, PASSWORD));
  }

  @Test
  void everyLoginAttemptCountsPerAddress() {
    String name = registered();
    for (int i = 0; i < 5; i++) assertThat(logIn(uniqueName(), PASSWORD).status()).isEqualTo(401);
    assertThat(logIn(name, PASSWORD).status()).isEqualTo(200);

    assertRefused(logIn(name, PASSWORD));
  }

  @Test
  void registrationsArePerAddressAndATakenNameDoesNotCount() {
    String first = uniqueName();
    browser().register(first, PASSWORD);
    Response taken = browser().post("/api/auth/register", new Credentials(first, PASSWORD));
    assertThat(taken.status()).isEqualTo(409);
    browser().register(uniqueName(), PASSWORD);

    BrowserClient third = browser();
    assertRefused(third.post("/api/auth/register", new Credentials(uniqueName(), PASSWORD)));
    // Refused before an account or a session is made.
    assertThat(third.get("/api/session").json().get("user").isNull()).isTrue();
  }

  @Test
  void registrationAttemptsCountWithLoginsPerAddress() {
    String taken = registered();
    for (int i = 0; i < 3; i++) {
      Response response = browser().post("/api/auth/register", new Credentials(taken, PASSWORD));
      assertThat(response.status()).isEqualTo(409);
    }
    for (int i = 0; i < 3; i++) assertThat(logIn(uniqueName(), PASSWORD).status()).isEqualTo(401);

    // Checking which names are taken is limited like guessing passwords.
    assertRefused(browser().post("/api/auth/register", new Credentials(taken, PASSWORD)));
  }

  @Test
  void aTakenNameIsA409EvenWithNoTokensLeft() {
    String first = uniqueName();
    browser().register(first, PASSWORD);
    browser().register(uniqueName(), PASSWORD);

    Response taken = browser().post("/api/auth/register", new Credentials(first, PASSWORD));

    assertThat(taken.status()).isEqualTo(409);
  }

  @Test
  void leaderboardRequestsArePerAddress() {
    BrowserClient browser = new BrowserClient(port);
    assertThat(browser.get("/api/leaderboards/map-click?method=click").status()).isEqualTo(200);
    assertThat(browser.get("/api/leaderboards/map-click?method=click&region=Europe").status())
        .isEqualTo(200);

    assertRefused(new BrowserClient(port).get("/api/leaderboards/flag-pick?method=pick"));
    // The place a round would have shares the bucket (ADR 0040).
    assertRefused(
        new BrowserClient(port)
            .get("/api/leaderboards/map-click/place?method=click" + "&score=1&durationMs=9000"));
  }

  @Test
  void playersPagesArePerAddressWhetherTheyExistOrNot() {
    String name = registered();
    assertThat(new BrowserClient(port).get("/api/players/" + name).status()).isEqualTo(200);
    assertThat(new BrowserClient(port).get("/api/players/nobody").status()).isEqualTo(404);

    assertRefused(new BrowserClient(port).get("/api/players/" + name));
  }

  @Test
  void readingOnesOwnGlobeIsPerAccount() {
    BrowserClient player = browser();
    player.register(uniqueName(), PASSWORD);
    assertThat(player.get("/api/progress/mine").status()).isEqualTo(200);
    assertThat(player.get("/api/progress/mine").status()).isEqualTo(200);

    assertRefused(player.get("/api/progress/mine"));
    BrowserClient other = browser();
    other.register(uniqueName(), PASSWORD);
    assertThat(other.get("/api/progress/mine").status()).isEqualTo(200);
  }

  /** Nor can repeats of a round read it without end; a new round always tells its changes. */
  @Test
  void aRepeatsGlobeChangesCostATokenOfTheGlobe() {
    BrowserClient player = browser();
    player.register(uniqueName(), PASSWORD);
    String id = UUID.randomUUID().toString();
    assertThat(player.post("/api/rounds", boardRound(id)).json().get("globe").isNull()).isFalse();
    for (int i = 0; i < 2; i++) {
      Response repeat = player.post("/api/rounds", boardRound(id));
      assertThat(repeat.json().get("globe").get("spotted").isEmpty()).isFalse();
    }

    Response noToken = player.post("/api/rounds", boardRound(id));

    assertThat(noToken.status()).isEqualTo(200);
    assertThat(noToken.json().get("globe").isNull()).isTrue();
    String next = UUID.randomUUID().toString();
    Response saved = player.post("/api/rounds", boardRound(next));
    assertThat(saved.status()).isEqualTo(201);
    assertThat(saved.json().get("globe").isNull()).isFalse();
  }

  private static Map<String, Object> round(String id) {
    return round(id, "map-click");
  }

  private static Map<String, Object> round(String id, String modeId) {
    Instant start = Instant.parse("2026-12-01T10:00:00Z");
    return Map.of(
        "id",
        id,
        "modeId",
        modeId,
        "method",
        modeId.equals("map-click") ? "click" : "pick",
        "regions",
        List.of("Europe"),
        "territories",
        false,
        "startedAt",
        start.toString(),
        "finishedAt",
        start.plusSeconds(60).toString(),
        "answers",
        List.of(
            Map.of(
                "targetId",
                "FRA",
                "answer",
                "FRA",
                "askedAt",
                start.toString(),
                "answeredAt",
                start.plusSeconds(10).toString())));
  }

  @Test
  void savingRoundsIsPerAccountAndARepeatDoesNotCount() {
    BrowserClient player = browser();
    player.register(uniqueName(), PASSWORD);
    String first = UUID.randomUUID().toString();
    assertThat(player.post("/api/rounds", round(first)).status()).isEqualTo(201);
    assertThat(player.post("/api/rounds", round(first)).status()).isEqualTo(200);
    assertThat(player.post("/api/rounds", round(UUID.randomUUID().toString())).status())
        .isEqualTo(201);

    assertRefused(player.post("/api/rounds", round(UUID.randomUUID().toString())));

    BrowserClient other = browser();
    other.register(uniqueName(), PASSWORD);
    assertThat(other.post("/api/rounds", round(UUID.randomUUID().toString())).status())
        .isEqualTo(201);
  }

  @Test
  void aRepeatIsAnsweredEvenWithNoTokensLeft() {
    BrowserClient player = browser();
    player.register(uniqueName(), PASSWORD);
    String first = UUID.randomUUID().toString();
    assertThat(player.post("/api/rounds", round(first)).status()).isEqualTo(201);
    assertThat(player.post("/api/rounds", round(UUID.randomUUID().toString())).status())
        .isEqualTo(201);

    // A retry after a lost answer still gets the saved round.
    assertThat(player.post("/api/rounds", round(first)).status()).isEqualTo(200);
  }

  /** A round that could be on a board: 10 questions in Europe, 20 seconds. */
  private static Map<String, Object> boardRound(String id) {
    Instant start = Instant.parse("2026-12-01T10:00:00Z");
    List<String> europe =
        List.of("FRA", "DEU", "ITA", "ESP", "PRT", "NLD", "BEL", "AUT", "CHE", "POL");
    List<Map<String, Object>> answers = new ArrayList<>();
    for (int i = 0; i < europe.size(); i++) {
      answers.add(
          Map.of(
              "targetId", europe.get(i),
              "answer", europe.get(i),
              "askedAt", start.plusSeconds(2L * i).toString(),
              "answeredAt", start.plusSeconds(2L * (i + 1)).toString()));
    }
    return Map.of(
        "id",
        id,
        "modeId",
        "map-click",
        "method",
        "click",
        "regions",
        List.of("Europe"),
        "territories",
        false,
        "startedAt",
        start.toString(),
        "finishedAt",
        start.plusSeconds(20).toString(),
        "answers",
        answers);
  }

  /** A repeat's place is a board query: it costs a leaderboard token (ADR 0022). */
  @Test
  void aRepeatsPlaceCostsALeaderboardToken() {
    BrowserClient player = browser();
    player.register(uniqueName(), PASSWORD);
    String id = UUID.randomUUID().toString();
    Response saved = player.post("/api/rounds", boardRound(id));
    assertThat(saved.status()).isEqualTo(201);
    assertThat(saved.json().get("place").isNull()).isFalse();

    for (int i = 0; i < 2; i++) {
      Response repeat = player.post("/api/rounds", boardRound(id));
      assertThat(repeat.status()).isEqualTo(200);
      assertThat(repeat.json().get("place").get("rank").asInt()).isEqualTo(1);
    }
    Response noToken = player.post("/api/rounds", boardRound(id));

    assertThat(noToken.status()).isEqualTo(200);
    assertThat(noToken.json().get("id").asString()).isEqualTo(id);
    assertThat(noToken.json().get("place").isNull()).isTrue();
    assertRefused(player.get("/api/leaderboards/map-click?method=click"));
  }

  /** The same for Fill the map (ADR 0053). */
  @Test
  void aRepeatedFillGamesPlaceCostsALeaderboardToken() {
    BrowserClient player = browser();
    player.register(uniqueName(), PASSWORD);
    Map<String, Object> game =
        Map.of(
            "id",
            UUID.randomUUID().toString(),
            "hard",
            false,
            "startedAt",
            "2026-12-01T10:00:00Z",
            "finishedAt",
            "2026-12-01T10:01:00Z",
            "durationMs",
            60_000,
            "found",
            List.of(Map.of("id", "FRA", "atMs", 0)));
    assertThat(player.post("/api/fill-results", game).status()).isEqualTo(201);

    for (int i = 0; i < 2; i++) {
      Response repeat = player.post("/api/fill-results", game);
      assertThat(repeat.status()).isEqualTo(200);
      assertThat(repeat.json().get("place").isNull()).isFalse();
    }
    Response noToken = player.post("/api/fill-results", game);

    assertThat(noToken.status()).isEqualTo(200);
    assertThat(noToken.json().get("result").get("id")).isNotNull();
    assertThat(noToken.json().get("place").isNull()).isTrue();
  }

  @Test
  void roundsTheServerRejectsDoNotCount() {
    BrowserClient player = browser();
    player.register(uniqueName(), PASSWORD);
    for (int i = 0; i < 3; i++) {
      Response rejected =
          player.post("/api/rounds", round(UUID.randomUUID().toString(), "no-such-mode"));
      assertThat(rejected.status()).isEqualTo(400);
    }

    for (int i = 0; i < 2; i++) {
      assertThat(player.post("/api/rounds", round(UUID.randomUUID().toString())).status())
          .isEqualTo(201);
    }
  }

  /** A logged-in player with a confirmed address, and full buckets. */
  private BrowserClient withEmail(String name) {
    BrowserClient browser = browser();
    browser.register(name, PASSWORD);
    EmailFixtures.confirmEmail(browser, PASSWORD, EmailFixtures.addressOf(name), mailer);
    limits.reset();
    return browser;
  }

  private Response requestReset(String account) {
    return browser().post("/api/auth/password-reset", Map.of("account", account));
  }

  @Test
  void resetRequestsArePerAddress() {
    for (int i = 0; i < 4; i++) assertThat(requestReset(uniqueName()).status()).isEqualTo(202);

    assertRefused(requestReset(uniqueName()));
  }

  @Test
  void resetMailPerAccountIsLimitedSilently() {
    String name = uniqueName();
    withEmail(name);
    String address = EmailFixtures.addressOf(name);
    int before = mailer.to(address).size();

    for (int i = 0; i < 3; i++) assertThat(requestReset(name).status()).isEqualTo(202);

    // Two mails, then nothing; the answer never changes, so it tells nothing about the account.
    assertThat(mailer.to(address)).hasSize(before + 2);
  }

  @Test
  void confirmationMailIsLimitedVisiblyPerAccountAndSilentlyPerRecipient() {
    String shared = "shared." + EmailFixtures.addressOf(uniqueName());
    BrowserClient first = browser();
    first.register(uniqueName(), PASSWORD);
    BrowserClient second = browser();
    second.register(uniqueName(), PASSWORD);
    limits.reset();
    Map<String, String> body = Map.of("email", shared, "password", PASSWORD);

    assertThat(first.post("/api/account/email", body).status()).isEqualTo(202);
    assertThat(first.post("/api/account/email", body).status()).isEqualTo(202);
    assertRefused(first.post("/api/account/email", body)); // the account's limit
    assertThat(second.post("/api/account/email", body).status()).isEqualTo(202);
    // The recipient's limit: answered the same, nothing sent. Others asking for an address
    // never show the owner a 429.
    assertThat(second.post("/api/account/email", body).status()).isEqualTo(202);

    assertThat(mailer.to(shared)).hasSize(3);
  }

  @Test
  void resetRequestsLeaveTheConfirmationLimitsAlone() {
    // A shared bucket would tell, by a 429 on the account screen, that someone asked for resets
    // to this address, and so that an account has it.
    String owner = uniqueName();
    withEmail(owner);
    String address = EmailFixtures.addressOf(owner);
    for (int i = 0; i < 2; i++) assertThat(requestReset(owner).status()).isEqualTo(202);
    BrowserClient first = browser();
    first.register(uniqueName(), PASSWORD);
    BrowserClient second = browser();
    second.register(uniqueName(), PASSWORD);
    Map<String, String> body = Map.of("email", address, "password", PASSWORD);

    assertThat(first.post("/api/account/email", body).status()).isEqualTo(202);
    assertThat(first.post("/api/account/email", body).status()).isEqualTo(202);
    assertThat(second.post("/api/account/email", body).status()).isEqualTo(202);
  }

  @Test
  void passwordChangesArePerAccount() {
    BrowserClient player = browser();
    player.register(uniqueName(), PASSWORD);
    String[] passwords = {PASSWORD, "battery staple", "third password", "fourth password"};

    for (int i = 0; i < 2; i++) {
      Map<String, String> body =
          Map.of("currentPassword", passwords[i], "newPassword", passwords[i + 1]);
      assertThat(player.post("/api/account/password", body).status()).isEqualTo(204);
    }

    assertRefused(
        player.post(
            "/api/account/password",
            Map.of("currentPassword", passwords[2], "newPassword", passwords[3])));
  }

  @Test
  void badLinksUseTheLoginAndRegistrationAddressLimit() {
    Map<String, String> reset = Map.of("token", "a".repeat(43), "password", "battery staple");
    for (int i = 0; i < 3; i++) {
      assertThat(browser().post("/api/auth/password-reset/confirm", reset).status()).isEqualTo(400);
      assertThat(
              browser().post("/api/auth/confirm-email", Map.of("token", "b".repeat(43))).status())
          .isEqualTo(400);
    }

    assertRefused(browser().post("/api/auth/password-reset/confirm", reset));
  }

  @Test
  void aResetLetsAnOwnerLockedOutByFailedLoginsBackIn() {
    String name = uniqueName();
    withEmail(name);
    for (int i = 0; i < 3; i++) assertThat(logIn(name, "wrong password").status()).isEqualTo(401);
    assertRefused(logIn(name, PASSWORD));
    assertThat(requestReset(name).status()).isEqualTo(202);
    String token = RecordingMailer.token(mailer.last(EmailFixtures.addressOf(name)).orElseThrow());

    Response reset =
        browser()
            .post(
                "/api/auth/password-reset/confirm",
                Map.of("token", token, "password", "battery staple"));

    assertThat(reset.status()).isEqualTo(200);
    assertThat(logIn(name, "battery staple").status()).isEqualTo(200);
  }

  @Test
  void wrongCurrentPasswordsCountAsFailedLogins() {
    String name = registered();
    BrowserClient player = browser();
    assertThat(player.post("/api/auth/login", new Credentials(name, PASSWORD)).status())
        .isEqualTo(200);
    Map<String, String> wrong =
        Map.of("currentPassword", "wrong password", "newPassword", "battery staple");
    Map<String, String> wrongEmail = Map.of("email", "a@example.org", "password", "wrong");
    assertThat(player.post("/api/account/password", wrong).status()).isEqualTo(400);
    assertThat(player.post("/api/account/email", wrongEmail).status()).isEqualTo(400);
    assertThat(player.post("/api/account/password", wrong).status()).isEqualTo(400);

    assertRefused(
        player.post(
            "/api/account/password",
            Map.of("currentPassword", PASSWORD, "newPassword", "battery staple")));
  }

  /**
   * Whoever asks for resets of someone else's account uses up their own bucket, not the owner's;
   * all requesters together are held to the account's.
   */
  @Test
  void resetMailIsLimitedPerRequesterAndPerAccount() {
    String name = uniqueName();
    withEmail(name);
    String address = EmailFixtures.addressOf(name);
    int before = mailer.to(address).size();
    ClientAddress stranger = ClientAddress.of("203.0.113.7");
    ClientAddress owner = ClientAddress.of("198.51.100.4");

    for (int i = 0; i < 3; i++) resets.requestByUsername(name, stranger);
    assertThat(mailer.to(address)).hasSize(before + 2); // the stranger's bucket
    resets.requestByUsername(name, owner);
    assertThat(mailer.to(address)).hasSize(before + 3); // the owner still gets one
    resets.requestByUsername(name, ClientAddress.of("192.0.2.9"));
    assertThat(mailer.to(address)).hasSize(before + 3); // the account's bucket
  }

  @Test
  void everyPasswordCheckOnTheAccountScreenCountsRightOrWrong() {
    BrowserClient player = browser();
    String name = uniqueName();
    player.register(name, PASSWORD);
    Map<String, String> remove = Map.of("password", PASSWORD);

    for (int i = 0; i < 5; i++) {
      assertThat(player.post("/api/account/email/remove", remove).status()).isEqualTo(204);
    }

    assertRefused(player.post("/api/account/email/remove", remove));
  }
}
