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
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRepository;

/**
 * Authentication and request rules (ADR 0011): a session cookie, CSRF tokens for single-page apps,
 * and every endpoint closed unless listed here as public. A session ends when its account is gone
 * (ADR 0016).
 */
@Configuration
public class SecurityConfig {

  @Bean
  SecurityFilterChain securityFilterChain(
      HttpSecurity http,
      CsrfTokenRepository csrfTokenRepository,
      SecurityProblems problems,
      AccountService accounts)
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
                .requestMatchers(HttpMethod.GET, "/api/leaderboards/*")
                .permitAll()
                .requestMatchers(HttpMethod.POST, "/api/auth/register", "/api/auth/login")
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
        // A session whose account was deleted ends here, before anything reads the login.
        .addFilterAfter(
            new SessionAccountFilter(accounts, problems), SecurityContextHolderFilter.class)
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
