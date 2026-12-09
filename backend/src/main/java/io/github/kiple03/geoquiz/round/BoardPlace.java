package io.github.kiple03.geoquiz.round;

/**
 * Where a player stands on a leaderboard, as told after saving a round (ADR 0022).
 *
 * @param region null for the whole world
 * @param rank the player's rank (shared by ties, as the board shows)
 * @param players how many players are on the board, the player included
 * @param thisRound whether the round just saved is the player's entry (else an earlier one is)
 */
public record BoardPlace(String region, int rank, int players, boolean thisRound) {}
