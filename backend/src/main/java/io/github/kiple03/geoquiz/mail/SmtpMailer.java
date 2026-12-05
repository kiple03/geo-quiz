package io.github.kiple03.geoquiz.mail;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

/**
 * Sends mail over SMTP ({@code spring.mail.*}) on one background thread, one mail after another
 * (ADR 0017). The rate limits keep the queue short. A mail that can't be sent is logged, without
 * its address, and dropped: nothing retries it.
 */
@Component
class SmtpMailer implements Mailer, AutoCloseable {

  private static final Logger log = LoggerFactory.getLogger(SmtpMailer.class);

  private final JavaMailSender sender;
  private final String from;
  private final ExecutorService executor =
      Executors.newSingleThreadExecutor(Thread.ofPlatform().name("mail").daemon().factory());

  SmtpMailer(JavaMailSender sender, MailProperties properties) {
    this.sender = sender;
    this.from = properties.from();
  }

  @Override
  public void send(Mail mail) {
    try {
      executor.execute(() -> deliver(mail));
    } catch (RejectedExecutionException e) {
      log.warn("Not sending \"{}\": shutting down", mail.subject());
    }
  }

  private void deliver(Mail mail) {
    SimpleMailMessage message = new SimpleMailMessage();
    message.setFrom(from);
    message.setTo(mail.to());
    message.setSubject(mail.subject());
    message.setText(mail.text());
    try {
      sender.send(message);
    } catch (RuntimeException e) { // MailException, or a bad address
      // Not the exception itself: its messages and the server's answers can hold the addresses.
      log.error("Could not send the mail \"{}\": {}", mail.subject(), causes(e));
    }
  }

  /** The class names of an exception and its causes, which hold no address. */
  static String causes(Throwable e) {
    StringBuilder names = new StringBuilder(e.getClass().getName());
    Throwable cause = e.getCause();
    for (int depth = 0; cause != null && depth < 10; depth++, cause = cause.getCause()) {
      names.append(" <- ").append(cause.getClass().getName());
    }
    return names.toString();
  }

  /** Lets queued mail go out on shutdown, for a few seconds at most. Spring calls it. */
  @Override
  public void close() throws InterruptedException {
    executor.shutdown();
    if (!executor.awaitTermination(10, TimeUnit.SECONDS)) {
      log.warn("Mail still queued at shutdown was not sent");
      executor.shutdownNow();
    }
  }
}
