/** What the games' lines on My scores work out from their bests. */

/** How many were played. */
export const sumOf = (bests: readonly { played: number }[]) =>
  bests.reduce((sum, b) => sum + b.played, 0);

/** The one with the largest share right or found, then the fastest. */
export const topShare = <T extends { score: number; total: number; durationMs: number }>(
  bests: readonly T[],
) =>
  bests.reduce<T | undefined>((a, b) => {
    if (!a) return b;
    const share = b.score * a.total - a.score * b.total;
    if (share !== 0) return share > 0 ? b : a;
    return b.durationMs < a.durationMs ? b : a;
  }, undefined);
