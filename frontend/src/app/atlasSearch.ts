import { useEffect } from 'react';
import { matchPath, useLocation } from 'react-router';
import { FILL_ID } from '../game/fill/fillSettings';
import { findGameMode } from '../game/modes/registry';
import { roundConfigFromSearch, roundSearchFor } from '../game/settings';

const STORAGE_KEY = 'geo-quiz.atlasSearch';

function remembered(): string {
  try {
    return sessionStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

/**
 * The search params that open the home page as the player last had it: the region and the
 * territories setting. Pages about a region (the home page, a game's) have them in their
 * URL; the others (settings, scores, …) get what this tab last had (ADR 0052). A board
 * counts only with a region in its URL: every board opens on the whole world. Boards and
 * Fill the map have no territories, so they leave that setting as it was.
 */
export function useAtlasSearch(): string {
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  const game = matchPath('/games/:id', pathname) ?? matchPath('/play/:id', pathname);
  const board = matchPath('/leaderboard/:id', pathname);
  const isMap = game?.params.id === FILL_ID;
  const isGame = isMap || findGameMode(game?.params.id) !== undefined;
  const here = roundConfigFromSearch('', params);
  if (pathname === '/' || (isGame && !isMap)) return roundSearchFor(here);
  const last = remembered();
  if (!isMap && !(board && here.regions.length > 0)) return last;
  const { territories } = roundConfigFromSearch('', new URLSearchParams(last));
  return roundSearchFor({ regions: here.regions, territories });
}

/** Remembers the region for the pages that don't have one: called once, by the header. */
export function useRememberAtlas(search: string) {
  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, search);
    } catch {
      // Not remembered: those pages lead to the whole world.
    }
  }, [search]);
}
