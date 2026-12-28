package io.github.kiple03.geoquiz.security;

import io.github.kiple03.geoquiz.account.AccountService;
import jakarta.servlet.DispatcherType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import org.springframework.security.web.authentication.logout.LogoutFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.session.SessionRepository;

/**
 * Authentication and request rules (ADR 0011): a session cookie, CSRF tokens for single-page apps,
 * and every endpoint closed unless listed here as public. A session ends when its account is gone
 * (ADR 0016) or its password changed (ADR 0017).
 */
@Configuration
public class SecurityConfig {

  @Bean
  SecurityFilterChain securityFilterChain(
      HttpSecurity http,
      CsrfTokenRepository csrfTokenRepository,
      SecurityProblems problems,
      AccountService accounts,
      SessionRepository<?> sessions)
      throws Exception {
    http.authorizeHttpRequests(requests ->
            requests
                // Error dispatches answer a request that was already let through or refused.
                .dispatcherTypeMatchers(DispatcherType.ERROR)
                .permitAll()
                // Health and its groups (/api/health/liveness, /readiness) for platform probes,
                // which have no login. Only the status is shown, never component details.
                // "/**" also matches zero segments, so this includes /api/health itself.
                .requestMatchers(HttpMethod.GET, "/api/health/**", "/api/session")
                .permitAll()
                // Leaderboards are public (ADR 0014); a logged-in player also sees their entry.
                // So is the place a round would have on one (ADR 0040).
                .requestMatchers(
                    HttpMethod.GET,
                    "/api/leaderboards",
                    "/api/leaderboards/*",
                    "/api/leaderboards/*/place")
                .permitAll()
                // Players' pages (ADR 0060): only what PlayerService.PlayerPage lists.
                .requestMatchers(HttpMethod.GET, "/api/players/*")
                .permitAll()
                // The Daily voyage (ADR 0068): played without an account too; then nothing is
                // stored.
                .requestMatchers(
                    HttpMethod.GET, "/api/voyage", "/api/voyage/round", "/api/voyage/pictures/*")
                .permitAll()
                .requestMatchers(HttpMethod.POST, "/api/voyage/round")
                .permitAll()
                // Count a finished game of A to Z, Find the city or Overland (ADRs 0077, 0078,
                // 0080); nothing is stored but the number.
                .requestMatchers(
                    HttpMethod.POST,
                    "/api/letters/games",
                    "/api/cities/games",
                    "/api/overland/games")
                .permitAll()
                .requestMatchers(HttpMethod.POST, "/api/auth/register", "/api/auth/login")
                .permitAll()
                // Password reset and email confirmation by mail link (ADR 0017): the player may
                // have no session, or open the link on another device.
                .requestMatchers(
                    HttpMethod.POST,
                    "/api/auth/password-reset",
                    "/api/auth/password-reset/confirm",
                    "/api/auth/confirm-email")
                .permitAll()
                .anyRequest()
                .authenticated())
        // The token travels in a readable XSRF-TOKEN cookie and comes back in X-XSRF-TOKEN.
        .csrf(csrf -> csrf.spa().csrfTokenRepository(csrfTokenRepository))
        .logout(logout ->
            logout
                .logoutUrl("/api/auth/logout")
                .deleteCookies("JSESSIONID")
                .logoutSuccessHandler(
                    new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)))
        // The frontend has its own login screen: no login page, Basic auth or redirects.
        .formLogin(AbstractHttpConfigurer::disable)
        .httpBasic(AbstractHttpConfigurer::disable)
        .requestCache(AbstractHttpConfigurer::disable)
        // A session whose account was deleted, or whose password changed, ends here, before
        // anything else reads the login.
        // After the logout filter: logging out never needs to know if the account still
        // exists. After the header filter too, so its
        // answers get the same security headers as every other.
        .addFilterAfter(new SessionAccountFilter(accounts, sessions, problems), LogoutFilter.class)
        .exceptionHandling(exceptions ->
            exceptions
                .authenticationEntryPoint(problems::notLoggedIn)
                .accessDeniedHandler(problems::accessDenied));
    return http.build();
  }

  /** Shared with {@code SessionLogin}, which issues a new token on login. */
  @Bean
  CsrfTokenRepository csrfTokenRepository() {
    CookieCsrfTokenRepository repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
    repository.setCookieCustomizer(cookie -> cookie.sameSite("Lax"));
    return repository;
  }

  /** Stores {@code {bcrypt}...} hashes today, and can still check them after a change. */
  @Bean
  PasswordEncoder passwordEncoder() {
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();
  }

  @Bean
  AuthenticationManager authenticationManager(
      AccountService accounts, PasswordEncoder passwordEncoder) {
    DaoAuthenticationProvider provider = new DaoAuthenticationProvider(accounts);
    provider.setPasswordEncoder(passwordEncoder);
    provider.setUserDetailsPasswordService(accounts);
    return new ProviderManager(provider);
  }
}
