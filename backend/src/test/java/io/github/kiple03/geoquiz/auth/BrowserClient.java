package io.github.kiple03.geoquiz.auth;

import java.io.IOException;
import java.net.CookieManager;
import java.net.HttpCookie;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.List;
import java.util.Optional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Talks to the running backend over real HTTP like the frontend will (ADR 0011): it keeps cookies,
 * and copies the {@code XSRF-TOKEN} cookie into the {@code X-XSRF-TOKEN} header of every POST.
 * Cookie behaviour (HttpOnly, SameSite, a new session id on login) is only visible this way, not
 * through MockMvc.
 */
public class BrowserClient {

  static final JsonMapper JSON = JsonMapper.builder().build();

  private final URI base;
  private final CookieManager cookies = new CookieManager();
  private final HttpClient http;

  public BrowserClient(int port) {
    this.base = URI.create("http://localhost:" + port);
    this.http = HttpClient.newBuilder().cookieHandler(cookies).build();
  }

  public record Response(int status, String body, HttpResponse<String> raw) {
    public JsonNode json() {
      return JSON.readTree(body);
    }

    /** The raw Set-Cookie header for that cookie, to check its attributes. */
    public Optional<String> setCookie(String name) {
      return raw.headers().allValues("Set-Cookie").stream()
          .filter(header -> header.startsWith(name + "="))
          .findFirst();
    }
  }

  public Response get(String path) {
    return send(HttpRequest.newBuilder(base.resolve(path)).GET());
  }

  /** A POST with the CSRF header, like the frontend sends. */
  public Response post(String path, Object body) {
    HttpRequest.Builder request = jsonPost(path, body);
    cookie("XSRF-TOKEN").ifPresent(token -> request.header("X-XSRF-TOKEN", token));
    return send(request);
  }

  /** A POST without the CSRF header, like a forged request from another site. */
  public Response postWithoutCsrfToken(String path, Object body) {
    return send(jsonPost(path, body));
  }

  public Optional<String> cookie(String name) {
    List<HttpCookie> all = cookies.getCookieStore().getCookies();
    return all.stream()
        .filter(c -> c.getName().equals(name) && !c.getValue().isEmpty())
        .map(HttpCookie::getValue)
        .findFirst();
  }

  /** Register (or log in) and check it worked. */
  public void register(String username, String password) {
    get("/api/session");
    Response response = post("/api/auth/register", new Credentials(username, password));
    if (response.status() != 201) {
      throw new AssertionError("Registration failed: " + response.status() + " " + response.body());
    }
  }

  public record Credentials(String username, String password) {}

  private HttpRequest.Builder jsonPost(String path, Object body) {
    return HttpRequest.newBuilder(base.resolve(path))
        .header("Content-Type", "application/json")
        .POST(
            BodyPublishers.ofString(body instanceof String s ? s : JSON.writeValueAsString(body)));
  }

  private Response send(HttpRequest.Builder request) {
    try {
      HttpResponse<String> response = http.send(request.build(), BodyHandlers.ofString());
      return new Response(response.statusCode(), response.body(), response);
    } catch (IOException e) {
      throw new IllegalStateException(e);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException(e);
    }
  }
}
