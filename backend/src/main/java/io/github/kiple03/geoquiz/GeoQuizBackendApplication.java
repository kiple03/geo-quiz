package io.github.kiple03.geoquiz;

import java.time.Clock;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
@ConfigurationPropertiesScan
public class GeoQuizBackendApplication {

  public static void main(String[] args) {
    SpringApplication.run(GeoQuizBackendApplication.class, args);
  }

  /** The server's time, e.g. when a round is saved. A bean so tests can fix it. */
  @Bean
  Clock clock() {
    return Clock.systemUTC();
  }
}
