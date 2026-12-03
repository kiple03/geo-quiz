package io.github.kiple03.geoquiz.round;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.repository.ListCrudRepository;

interface RoundRepository extends ListCrudRepository<Round, Long> {

  /** Served by the unique constraint on {@code (user_id, client_round_id)}. */
  Optional<Round> findByUserIdAndClientRoundId(long userId, UUID clientRoundId);
}
