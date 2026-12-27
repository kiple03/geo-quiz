package io.github.kiple03.geoquiz;

import com.zaxxer.hikari.HikariDataSource;
import java.time.Duration;
import java.time.Instant;
import org.springframework.test.context.TestContext;
import org.springframework.test.context.TestExecutionListener;

/**
 * After every test class that starts the application: all its database connections must have been
 * given back. One that isn't, e.g. by a query's {@code stream()} that nobody closes, is gone until
 * a restart, and without any left the API is down. In {@code META-INF/spring.factories}, so it is
 * there for each test class.
 */
class ConnectionLeakCheck implements TestExecutionListener {

  /** A request or a job in the background may still be at work. */
  private static final Duration PATIENCE = Duration.ofSeconds(5);

  @Override
  public void afterTestClass(TestContext context) throws InterruptedException {
    if (!context.hasApplicationContext()) return;
    var pools = context.getApplicationContext().getBeansOfType(HikariDataSource.class).values();
    for (HikariDataSource pool : pools) {
      Instant end = Instant.now().plus(PATIENCE);
      while (held(pool) > 0) {
        if (Instant.now().isAfter(end)) {
          throw new AssertionError(
              "%d database connections were never given back".formatted(held(pool)));
        }
        Thread.sleep(50);
      }
    }
  }

  private static int held(HikariDataSource pool) {
    var state = pool.isClosed() ? null : pool.getHikariPoolMXBean();
    return state == null ? 0 : state.getActiveConnections();
  }
}
