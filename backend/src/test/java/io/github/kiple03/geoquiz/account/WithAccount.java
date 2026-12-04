package io.github.kiple03.geoquiz.account;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.springframework.security.test.context.support.WithSecurityContext;

/**
 * Runs a MockMvc test logged in as a new account that exists in the database, as the session check
 * needs ({@code SessionAccountFilter}, ADR 0016). {@code @WithMockUser} would be logged out by it.
 */
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.METHOD, ElementType.TYPE})
@WithSecurityContext(factory = WithAccountSecurityContextFactory.class)
public @interface WithAccount {}
