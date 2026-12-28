import type { TileOutline } from '../../data/outlines';
import { WORLD } from '../regionChoice';

/**
 * What the home tiles' pictures show for each region choice (a region's slug, WORLD for
 * the whole world; ADR 0024): the country Find the country shows, the country whose first
 * capital Capitals shows (another one, so the two tiles don't look alike), the three flags on
 * Flags, and the shape on Outlines. Every id is in its region and has a flag (tested).
 */
export interface TileSample {
  country: string;
  capital: string;
  flags: readonly [string, string, string];
  outline: TileOutline;
}

export const TILE_SAMPLES: Readonly<Record<string, TileSample>> = {
  [WORLD]: { country: 'BRA', capital: 'IND', flags: ['JPN', 'BRA', 'KEN'], outline: 'ITA' },
  africa: { country: 'KEN', capital: 'ETH', flags: ['GHA', 'KEN', 'EGY'], outline: 'ZAF' },
  americas: { country: 'PER', capital: 'MEX', flags: ['PER', 'BRA', 'CAN'], outline: 'CAN' },
  asia: { country: 'VNM', capital: 'MNG', flags: ['VNM', 'JPN', 'KOR'], outline: 'JPN' },
  europe: { country: 'POL', capital: 'ESP', flags: ['POL', 'SWE', 'ITA'], outline: 'GBR' },
  oceania: { country: 'AUS', capital: 'PNG', flags: ['NZL', 'AUS', 'FJI'], outline: 'NZL' },
};

/** The sample for a choice; the world's for several regions (null). */
export const tileSample = (choice: string | null): TileSample =>
  TILE_SAMPLES[choice ?? WORLD] ?? TILE_SAMPLES[WORLD];
