import { ApiError } from '../../data/api';
import type { AnswerMethod } from '../../game/engine/types';
import { findRegionBySlug } from '../../game/regions';
import { WORLD, regionChoice } from '../regionChoice';
import { regionsText } from '../scores/scoresLinks';

/** Router state from a board back to the first page: its line gets the focus back. */
export interface BackFromBoard {
  board: string;
}

/**
 * A board's key on the first page, as on its line's `data-board`: by answer method, or for
 * Fill the map by its map (ADR 0054).
 */
export const boardKey = (modeId: string, kind: AnswerMethod | 'normal' | 'hard') =>
  `${modeId}:${kind}`;

const REGION_PARAM = 'region';
/** The whole world, said in the URL: without it the page opens on the region last played. */
const WORLD_VALUE = 'world';

/** The first page's search params for a region choice (`REGION_OPTIONS`; ADR 0056). */
export const boardsSearchFor = (choice: string) =>
  new URLSearchParams({ [REGION_PARAM]: choice || WORLD_VALUE }).toString();

/** The region choice in the first page's URL; null when it has none that exists. */
export function boardsChoice(params: URLSearchParams): string | null {
  const slug = params.get(REGION_PARAM)?.trim().toLowerCase();
  if (slug === WORLD_VALUE) return WORLD;
  return (slug && findRegionBySlug(slug)?.slug) || null;
}

/**
 * The page above a board: the first page at the board's region, with the focus on the
 * board's line. Several regions are on no board: then the page as it opens.
 */
export function boardsParent(
  regions: readonly string[],
  ...line: Parameters<typeof boardKey>
): { pathname: string; search?: string; label: string; state: BackFromBoard } {
  const choice = regionChoice(regions);
  return {
    pathname: '/leaderboard',
    state: { board: boardKey(...line) },
    ...(choice === null
      ? { label: 'All leaderboards' }
      : { search: boardsSearchFor(choice), label: `${regionsText(regions)}: all games` }),
  };
}

/**
 * Why a board (or the first page) couldn't be shown. A rate limit (429, ADR 0015) says how
 * long to wait.
 */
export function errorMessage(error: unknown, what: 'leaderboard' | 'leaderboards'): string {
  if (error instanceof ApiError) {
    if (!error.reachedApi)
      return `Can’t reach the server right now, so the ${what} can’t be shown.`;
    if (error.status === 429) return error.message;
  }
  return `Something went wrong loading the ${what}.`;
}
