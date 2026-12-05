package io.github.kiple03.geoquiz.mail;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Records mail instead of sending it, for tests (ADR 0017). {@code TestcontainersConfiguration}
 * makes it the {@link Mailer} of every test context. Synchronous, so a test sees the mail as soon
 * as the request has answered.
 */
public class RecordingMailer implements Mailer {

  private static final Pattern TOKEN = Pattern.compile("#token=([A-Za-z0-9_-]+)");

  private final List<Mail> sent = new ArrayList<>();

  @Override
  public synchronized void send(Mail mail) {
    sent.add(mail);
  }

  /** How many mails were sent so far, to anyone. */
  public synchronized int count() {
    return sent.size();
  }

  /** Every mail sent to this address so far, oldest first. */
  public synchronized List<Mail> to(String address) {
    return sent.stream().filter(mail -> mail.to().equalsIgnoreCase(address)).toList();
  }

  /** The newest mail to this address, if any. */
  public Optional<Mail> last(String address) {
    List<Mail> mails = to(address);
    return mails.isEmpty() ? Optional.empty() : Optional.of(mails.getLast());
  }

  /** The token in a mail's link. */
  public static String token(Mail mail) {
    Matcher matcher = TOKEN.matcher(mail.text());
    if (!matcher.find()) throw new AssertionError("No link in: " + mail.text());
    return matcher.group(1);
  }
}
