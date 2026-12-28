import { apiFetch, unreachable } from './api';

/** How far the player is with a letter of A to Z (ADR 0077). */
export interface LetterResult {
  letter: string;
  /** The most of its countries found in one go. */
  found: number;
  /** Whether all of them once were: that stays, also if the letter gets another country. */
  collected: boolean;
}

/**
 * The endpoints of A to Z. An interface so tests can pass their own; the app uses
 * `letterResultsApi`. Errors are `ApiError`s.
 */
export interface LetterResultsApi {
  /** The logged-in player's letters: those they have found a country of. */
  mine(): Promise<LetterResult[]>;
  /** Adds what was found of each letter, where it is more than before; all letters after that. */
  add(found: Readonly<Record<string, number>>): Promise<LetterResult[]>;
  /** Counts a finished letter for the statistics (ADR 0070): not which, nor whose. */
  countGame(): Promise<void>;
}

export const letterResultsApi: LetterResultsApi = {
  mine: async () => parse(await apiFetch('/letters/mine')),
  add: async (found) => parse(await apiFetch('/letters/mine', { method: 'POST', body: { found } })),
  async countGame() {
    await apiFetch('/letters/games', { method: 'POST' });
  },
};

function parse(value: unknown): LetterResult[] {
  const letters = (value as { letters?: unknown } | null)?.letters;
  if (!Array.isArray(letters)) throw unreachable(200);
  return letters.map((entry: unknown) => {
    const { letter, found, collected } = (entry ?? {}) as Partial<LetterResult>;
    if (typeof letter !== 'string' || typeof found !== 'number' || typeof collected !== 'boolean') {
      throw unreachable(200);
    }
    return { letter, found, collected };
  });
}
