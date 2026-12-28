import { matchPath } from 'react-router';
import { useAuth } from '../auth/authContext';
import { CITIES_ID, citySettingsFrom, sameCitySettings } from '../game/cities/cityGames';
import { useWaitingCities } from '../game/cities/useWaitingCities';
import { fillSettingsAt, sameSettings as sameFillSettings } from '../game/fill/fillSettings';
import { useWaitingFill } from '../game/fill/useWaitingFill';
import { gameTitleAt } from '../game/games';
import { lengthFrom, OVERLAND_ID } from '../game/overland/overlandGames';
import { useWaitingJourney } from '../game/overland/useWaitingJourney';
import { sameSettings } from '../game/pendingRound';
import { roundConfigFromSearch } from '../game/settings';
import { shownResultsAt } from '../game/shownResults';
import { useWaitingRound } from '../game/useWaitingRound';
import { useCameFrom, type CameFrom } from './cameFrom';

/** The page the player came from, with the words that lead back to it. */
export interface WayBack {
  from: CameFrom;
  label: string;
}

/**
 * The way back to the page the player came from (ADR 0052), for `BackLine` and the header's
 * buttons; undefined if there is none, or it isn't gone back to. An unfinished round isn't.
 */
export function useWayBack(): WayBack | undefined {
  const { state } = useAuth();
  const from = useCameFrom();
  const label = from && labelFor(from, state.status === 'user' ? state.user.username : undefined);
  return label ? { from, label } : undefined;
}

/**
 * The same for a header button pressed again (ADR 0058), which goes back to a round or a map
 * left unfinished too, as long as it still waits: the page would start a new one otherwise.
 */
export function useHeaderWayBack(): WayBack | undefined {
  const back = useWayBack();
  const from = useCameFrom();
  const round = useWaitingRound()?.state.config;
  const map = useWaitingFill();
  const cities = useWaitingCities()?.round;
  const journey = useWaitingJourney()?.round;
  if (back || !from) return back;
  const id = matchPath('/play/:id', from.pathname)?.params.id;
  if (!id) return undefined;
  const params = new URLSearchParams(from.search);
  const fill = fillSettingsAt(id, params);
  if (fill) {
    const waits = map && sameFillSettings(map, fill);
    return waits ? { from, label: 'Back to your map' } : undefined;
  }
  if (id === CITIES_ID) {
    const waits = cities && sameCitySettings(cities, citySettingsFrom(params));
    return waits ? { from, label: 'Back to your round' } : undefined;
  }
  if (id === OVERLAND_ID) {
    const waits = journey?.length === lengthFrom(params);
    return waits ? { from, label: 'Back to your journey' } : undefined;
  }
  const waits = round && sameSettings(round, roundConfigFromSearch(id, params));
  return waits ? { from, label: 'Back to your round' } : undefined;
}

const PAGES: readonly [path: string, label: string][] = [
  ['/', 'Back to the atlas'],
  ['/leaderboard', 'Back to the leaderboards'],
  ['/leaderboard/:id', 'Back to the leaderboard'],
  ['/me', 'Back to your discoveries'],
  ['/scores/*', 'Back to your scores'],
  ['/settings', 'Back to settings'],
  ['/account', 'Back to your account'],
  ['/statistics', 'Back to the statistics'],
  ['/voyage', 'Back to the voyage'],
  ['/privacy', 'Back to the privacy page'],
];

/** The words for a page the player came from; undefined for one that isn't gone back to. */
function labelFor({ key, pathname }: CameFrom, username: string | undefined) {
  if (matchPath('/play/:id', pathname)) {
    return shownResultsAt(key, username) && 'Back to your results';
  }
  const game = matchPath('/games/:id', pathname)?.params.id;
  if (game) {
    const title = gameTitleAt(game);
    return title && `Back to ${title}`;
  }
  const player = matchPath('/players/:username', pathname)?.params.username;
  if (player) return `Back to ${player}`;
  return PAGES.find(([path]) => matchPath(path, pathname))?.[1];
}
