package io.github.kiple03.geoquiz.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.core.convert.ConversionService;
import org.springframework.core.convert.support.GenericConversionService;
import org.springframework.core.serializer.support.DeserializingConverter;
import org.springframework.core.serializer.support.SerializationFailedException;
import org.springframework.core.serializer.support.SerializingConverter;

/** Login sessions in the database, through Spring Session JDBC (ADR 0033). */
@Configuration
class SessionStoreConfig {

  private static final Logger log = LoggerFactory.getLogger(SessionStoreConfig.class);

  /**
   * How a session's login is stored: Java serialization, Spring Session's default. A login written
   * by an older version of the app or of Spring Security may not be readable after an upgrade. Then
   * the player is logged out (no login in the session) instead of getting an error on every request
   * until their cookie expires.
   *
   * <p>Spring Session finds it by this name. Not a candidate for other injection points, which want
   * Spring MVC's conversion service.
   */
  @Bean(defaultCandidate = false)
  ConversionService springSessionConversionService() {
    DeserializingConverter reader =
        new DeserializingConverter(SessionStoreConfig.class.getClassLoader());
    GenericConversionService service = new GenericConversionService();
    service.addConverter(Object.class, byte[].class, new SerializingConverter());
    service.addConverter(
        byte[].class,
        Object.class,
        bytes -> {
          try {
            return reader.convert(bytes);
          } catch (SerializationFailedException e) {
            // One line, not the trace: it comes with every request until the player logs in again.
            log.warn(
                "Stored session can't be read (an older version's?): logged out. {}",
                NestedExceptionUtils.getMostSpecificCause(e).toString());
            return null;
          }
        });
    return service;
  }
}
