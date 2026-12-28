import { areaSearchFor, areaSettingsFromSearch, AREA_WORDS, AREAS_ID } from '../areas/areaGames';
import type { FillBoardSettings } from '../../data/fillResults';
import { findRegionByName, findRegionBySlug } from '../regions';
import type { FillSettings } from './fillGame';

/**
 * Fill the map (ADR 0047): its id in URLs (`/games/fill-the-map`, `/play/fill-the-map`,
 * `/leaderboard/fill-the-map`, `/scores/fill-the-map`) and in saved results.
 */
export const FILL_ID = 'fill-the-map';
export const FILL_TITLE = 'Fill the map';

/** What a game is like, by map (ADR 0044): the start screen's description. */
export const FILL_DESCRIPTIONS = {
  normal: 'Type every country you can think of, in any order, until the map is full.',
  hard: 'Type every country you can think of, on a blank map: no borders to help you.',
} as const;

const REGION_PARAM = 'region';
/** `map=hard` for hard mode; left out for normal. */
const MAP_PARAM = 'map';
const HARD = 'hard';

/**
 * The settings in the URL: one region (the first known one) or the whole world, and hard
 * mode. Bad values are ignored, so a broken link still starts a game of the whole world.
 */
export function fillSettingsFromSearch(params: URLSearchParams): FillSettings {
  const region =
    params
      .getAll(REGION_PARAM)
      .map((slug) => findRegionBySlug(slug))
      .find((r) => r !== undefined)?.name ?? null;
  return { region, hard: params.get(MAP_PARAM)?.trim().toLowerCase() === HARD };
}

/**
 * The settings of the game on a page with this id (`/games/<id>`, `/play/<id>`): Fill the map, or
 * that of "States and counties" (ADR 0069); undefined for every other game.
 */
export function fillSettingsAt(
  id: string | undefined,
  params: URLSearchParams,
): FillSettings | undefined {
  if (id === FILL_ID) return fillSettingsFromSearch(params);
  const area = id === AREAS_ID ? areaSettingsFromSearch(params) : undefined;
  return area?.game === 'fill' ? { region: null, hard: false, country: area.country } : undefined;
}

/** The id of the pages a game with these settings is on. */
export const fillIdOf = ({ country }: Partial<FillSettings>) => (country ? AREAS_ID : FILL_ID);

/** The search params for `settings`, without "?"; empty for the whole world, normal. */
export function fillSearchFor({ region, hard, country }: Partial<FillSettings>): string {
  if (country) return areaSearchFor({ country, game: 'fill' });
  const params = new URLSearchParams();
  const found = region ? findRegionByName(region) : undefined;
  if (found) params.set(REGION_PARAM, found.slug);
  if (hard) params.set(MAP_PARAM, HARD);
  return params.toString();
}

export const sameSettings = (a: FillSettings, b: FillSettings | undefined) =>
  a.region === b?.region && a.hard === b.hard && a.country === b.country;

/** "Whole world", "Europe · Hard", "Norway". */
export function fillAreaLabel({ region, hard, country }: FillSettings): string {
  if (country) return AREA_WORDS[country].label;
  const where = region ? (findRegionByName(region)?.label ?? region) : 'Whole world';
  return hard ? `${where} · Hard` : where;
}

/** The parts of a page title: "Fill the map · Europe · Hard" (ADR 0031). */
export function fillTitleParts({ region, hard, country }: FillSettings): string[] {
  if (country) return [FILL_TITLE, AREA_WORDS[country].label];
  const where = region ? (findRegionByName(region)?.label ?? region) : null;
  return [FILL_TITLE, ...(where ? [where] : []), ...(hard ? ['Hard'] : [])];
}

/** The board of these settings (ADR 0054), for a link; not of counties or states, on none. */
export const fillBoardLink = (settings: FillBoardSettings) => ({
  pathname: `/leaderboard/${FILL_ID}`,
  search: fillSearchFor(settings),
});

/** "the world leaderboard", "the hard Europe leaderboard". */
export function fillBoardName({ region, hard }: FillBoardSettings): string {
  const where = region ? (findRegionByName(region)?.label ?? region) : 'world';
  return `the ${hard ? 'hard ' : ''}${where} leaderboard`;
}

/** The clock as shown: "6:41", "1:02:14". */
export function formatFillClock(ms: number): string {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** A saved game in short: "176 of 197 in 16:20". */
export const fillScoreText = (game: { found: number; total: number; durationMs: number }) =>
  `${game.found} of ${game.total} in ${formatFillClock(game.durationMs)}`;
