import { apiFetch, unreachable } from './api';

/** How long a journey is, by the countries between its ends (ADR 0080). */
export type JourneyLength = 'short' | 'medium' | 'long';
export const JOURNEY_LENGTHS: readonly JourneyLength[] = ['short', 'medium', 'long'];

export interface JourneyScore {
  /** How many countries more than a perfect route were named; 0 for a perfect one. */
  extra: number;
  durationMs: number;
}

/** The player's best journey of a length (ADR 0080). */
export interface JourneyBest extends JourneyScore {
  length: JourneyLength;
  savedAt: number;
}

/** A journey that arrived, to save. The server makes it again to work out the score. */
export interface JourneyToSave {
  length: JourneyLength;
  from: string;
  to: string;
  /** The ids of every country named, in order, also those that didn't border. */
  named: readonly string[];
  /** How many of them were shown to the player, each for one extra. */
  shown: number;
  durationMs: number;
}

/**
 * The endpoints of Overland. An interface so tests can pass their own; the app uses
 * `overlandResultsApi`. Errors are `ApiError`s.
 */
export interface OverlandResultsApi {
  bests(): Promise<JourneyBest[]>;
  /** Keeps the journey if it is the player's best; the same again changes nothing. */
  save(journey: JourneyToSave): Promise<JourneyBest[]>;
  /** Counts a journey that is over for the statistics (ADR 0070): nothing about it. */
  countGame(): Promise<void>;
}

export const overlandResultsApi: OverlandResultsApi = {
  bests: async () => parse(await apiFetch('/overland/mine')),
  save: async (journey) =>
    parse(await apiFetch('/overland/mine', { method: 'POST', body: journey })),
  async countGame() {
    await apiFetch('/overland/games', { method: 'POST' });
  },
};

/** By the server's rule for bests: the fewest countries extra, then the fastest. */
export const isBetterJourney = (a: JourneyScore, b: JourneyScore) =>
  (a.extra - b.extra || a.durationMs - b.durationMs) < 0;

/** The one to show of several: the fewest countries extra, on the longest journey. */
export const topJourney = (bests: readonly JourneyBest[]) =>
  bests.reduce<JourneyBest | undefined>((a, b) => {
    if (!a) return b;
    const longer = JOURNEY_LENGTHS.indexOf(b.length) - JOURNEY_LENGTHS.indexOf(a.length);
    return (a.extra - b.extra || longer) > 0 ? b : a;
  }, undefined);

/** The best of a length, if the player has one. */
export const journeyBestFor = (bests: readonly JourneyBest[], length: JourneyLength) =>
  bests.find((best) => best.length === length);

function parse(value: unknown): JourneyBest[] {
  const bests = (value as { bests?: unknown } | null)?.bests;
  if (!Array.isArray(bests)) throw unreachable(200);
  return (bests as (Partial<Record<keyof JourneyBest, unknown>> | null)[]).map((entry) => {
    const { length, extra, durationMs, savedAt } = entry ?? {};
    const known = JOURNEY_LENGTHS.find((l) => l === length);
    const saved = typeof savedAt === 'string' ? Date.parse(savedAt) : NaN;
    if (
      !known ||
      typeof extra !== 'number' ||
      typeof durationMs !== 'number' ||
      Number.isNaN(saved)
    ) {
      throw unreachable(200);
    }
    return { length: known, extra, durationMs, savedAt: saved };
  });
}
