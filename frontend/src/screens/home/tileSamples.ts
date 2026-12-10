import { WORLD } from '../regionChoice';

/**
 * What the home tiles' pictures show for each region choice (a region's slug, WORLD for
 * the whole world; ADR 0024): the country Find the country and Capitals show (its first
 * capital), and the three flags on Flags. Every id is in its region and has a flag
 * (tested).
 */
export interface TileSample {
  country: string;
  flags: readonly [string, string, string];
}

export const TILE_SAMPLES: Readonly<Record<string, TileSample>> = {
  [WORLD]: { country: 'BRA', flags: ['JPN', 'BRA', 'KEN'] },
  africa: { country: 'KEN', flags: ['GHA', 'KEN', 'EGY'] },
  americas: { country: 'PER', flags: ['PER', 'BRA', 'CAN'] },
  asia: { country: 'VNM', flags: ['VNM', 'JPN', 'KOR'] },
  europe: { country: 'POL', flags: ['POL', 'SWE', 'ITA'] },
  oceania: { country: 'NZL', flags: ['NZL', 'AUS', 'FJI'] },
};

/** The sample for a choice; the world's for several regions (null). */
export const tileSample = (choice: string | null): TileSample =>
  TILE_SAMPLES[choice ?? WORLD] ?? TILE_SAMPLES[WORLD];
