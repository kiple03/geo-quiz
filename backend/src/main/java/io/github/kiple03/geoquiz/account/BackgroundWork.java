package io.github.kiple03.geoquiz.account;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.DependsOn;
import org.springframework.stereotype.Component;

/**
 * Work a request doesn't wait for (ADR 0065), on one background thread, one after another. The rate
 * limits keep the queue short. Work that fails is logged and dropped. Tests replace it with one
 * that runs the work at once.
 *
 * <p>Closed before the mailer (that is what {@code DependsOn} is for): its last work can still send
 * mail.
 */
@Component
@DependsOn("smtpMailer")
public class BackgroundWork implements AutoCloseable {

  private static final Logger log = LoggerFactory.getLogger(BackgroundWork.class);

  private final ExecutorService executor =
      Executors.newSingleThreadExecutor(Thread.ofPlatform().name("background").daemon().factory());

  public void run(Runnable work) {
    try {
      executor.execute(() -> {
        try {
          work.run();
        } catch (RuntimeException e) {
          log.error("Background work failed", e);
        }
      });
    } catch (RejectedExecutionException e) {
      log.warn("Background work dropped: shutting down");
    }
  }

  /** Lets queued work finish on shutdown, for a few seconds at most. Spring calls it. */
  @Override
  public void close() throws InterruptedException {
    executor.shutdown();
    if (!executor.awaitTermination(10, TimeUnit.SECONDS)) {
      log.warn("Background work still queued at shutdown was dropped");
      executor.shutdownNow();
    }
  }
}
