package io.github.kiple03.geoquiz.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolderStrategy;
import org.springframework.security.web.authentication.session.CompositeSessionAuthenticationStrategy;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.stereotype.Component;

/**
 * Stores a successful login in the session: what Spring's form login does, for our JSON login and
 * register endpoints (ADR 0011), and for a session that changed its password (ADR 0017).
 */
@Component
public class SessionLogin {

  private final SecurityContextHolderStrategy contextHolder =
      SecurityContextHolder.getContextHolderStrategy();
  private final SecurityContextRepository contextRepository =
      new HttpSessionSecurityContextRepository();
  private final SessionAuthenticationStrategy sessionStrategy;

  SessionLogin(CsrfTokenRepository csrfTokenRepository) {
    // A new session (against session fixation) and a new CSRF token.
    this.sessionStrategy =
        new CompositeSessionAuthenticationStrategy(
            List.of(
                (authentication, request, response) -> endOldSession(request),
                new CsrfAuthenticationStrategy(csrfTokenRepository)));
  }

  /**
   * A login always starts a new session rather than giving the old one a new id. Sessions are rows
   * in the database (ADR 0033): if another request of the old one ended it meanwhile, e.g. because
   * the password changed, updating its row would store nothing and lose this login without an
   * error.
   */
  private static void endOldSession(HttpServletRequest request) {
    HttpSession old = request.getSession(false);
    if (old != null) old.invalidate();
  }

  /** Stores the login, with a new session id and a new CSRF token, both set in this response. */
  public void logIn(
      Authentication authentication, HttpServletRequest request, HttpServletResponse response) {
    sessionStrategy.onAuthentication(authentication, request, response);
    SecurityContext context = contextHolder.createEmptyContext();
    context.setAuthentication(authentication);
    contextHolder.setContext(context);
    contextRepository.saveContext(context, request, response);
    // The CSRF strategy dropped the old token; create the new one now, so this response sets
    // its cookie and the client's next POST works without another request first.
    if (request.getAttribute(CsrfToken.class.getName()) instanceof CsrfToken token) {
      token.getToken();
    }
  }
}
