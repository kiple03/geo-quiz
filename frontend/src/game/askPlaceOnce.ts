let last: { id: string; rank: Promise<number | null> } | null = null;

/**
 * The place results that aren't saved would have, asked once however often they are shown again
 * (ADR 0052): the server counts the question as a game finished (ADR 0070). One slot, as only the
 * last results are ever shown again. Asked again after a failure, and after a reload.
 */
export function askPlaceOnce(
  id: string,
  ask: () => Promise<number | null>,
): Promise<number | null> {
  if (last?.id === id) return last.rank;
  const rank = ask();
  const asked = { id, rank };
  last = asked;
  rank.catch(() => {
    if (last === asked) last = null;
  });
  return rank;
}
