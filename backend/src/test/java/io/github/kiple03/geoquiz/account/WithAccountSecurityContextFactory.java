package io.github.kiple03.geoquiz.account;

import java.time.Instant;
import java.util.UUID;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.test.context.support.WithSecurityContextFactory;

/** Saves a new account for {@link WithAccount} and logs in as it. */
class WithAccountSecurityContextFactory implements WithSecurityContextFactory<WithAccount> {

  private final UserRepository users;

  WithAccountSecurityContextFactory(UserRepository users) {
    this.users = users;
  }

  @Override
  public SecurityContext createSecurityContext(WithAccount annotation) {
    String name = "w" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    AccountUser player =
        AccountUser.of(users.save(new User(null, name, "{noop}unused", Instant.now(), null, 0)));
    SecurityContext context = SecurityContextHolder.createEmptyContext();
    context.setAuthentication(
        UsernamePasswordAuthenticationToken.authenticated(player, null, player.getAuthorities()));
    return context;
  }
}
