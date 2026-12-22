package io.github.kiple03.geoquiz.round;

import org.springframework.data.repository.ListCrudRepository;

/**
 * Stores rounds with their answers. Read them with {@code RoundService}'s queries: reading a {@link
 * Round} here takes a second database connection for its answers while the first is still in use.
 */
interface RoundRepository extends ListCrudRepository<Round, Long> {}
