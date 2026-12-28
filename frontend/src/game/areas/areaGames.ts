import type { AreaCountry } from '../../data/areas';
import { defaultRoundConfig, type RoundConfig } from '../engine/types';

/**
 * "States and counties" (ADR 0069): games on the counties of Norway and the states of the US.
 * Its id in URLs (`/games/…`, `/play/…`, `/leaderboard/…`, `/scores/states-and-counties`).
 */
export const AREAS_ID = 'states-and-counties';
export const AREAS_TITLE = 'States and counties';
/** The heading it is under, on the home page, the leaderboards and My scores. */
export const OTHER_MODES = 'Other modes';

/**
 * "Find the county" or "Find the state", like "Find the country" but asking every place once: the
 * first game, and the one with a leaderboard (ADR 0075). And Fill the map.
 */
export type AreaGame = 'find' | 'fill';
export const AREA_GAME_IDS: readonly AreaGame[] = ['find', 'fill'];

/** The countries in words, Norway first, and how many places each has (as in its data). */
export const AREA_WORDS: Readonly<
  Record<AreaCountry, { label: string; one: string; many: string; count: number }>
> = {
  no: { label: 'Norway', one: 'county', many: 'counties', count: 15 },
  us: { label: 'United States', one: 'state', many: 'states', count: 50 },
};

export const areaGameLabel = (country: AreaCountry, game: AreaGame) =>
  game === 'find' ? `Find the ${AREA_WORDS[country].one}` : 'Fill the map';
export const areaGameOptions = (country: AreaCountry) =>
  AREA_GAME_IDS.map((value) => ({ value, label: areaGameLabel(country, value) }));

export const AREA_COUNTRY_OPTIONS = (['no', 'us'] as const).map((value) => ({
  value,
  label: AREA_WORDS[value].label,
}));

export interface AreaSettings {
  country: AreaCountry;
  game: AreaGame;
}

/** The settings in the URL (`?country=us&game=fill`); left out: Norway, find the county. */
export function areaSettingsFromSearch(params: URLSearchParams): AreaSettings {
  return {
    country: params.get('country')?.trim().toLowerCase() === 'us' ? 'us' : 'no',
    game: params.get('game')?.trim().toLowerCase() === 'fill' ? 'fill' : 'find',
  };
}

export function areaSearchFor({ country, game }: Partial<AreaSettings>): string {
  const params = new URLSearchParams();
  if (country === 'us') params.set('country', country);
  if (game === 'fill') params.set('game', game);
  return params.toString();
}

/** The one leaderboard of "States and counties" (ADR 0075), on a country. */
export const areaBoardLink = (country: AreaCountry) => ({
  pathname: `/leaderboard/${AREAS_ID}`,
  search: areaSearchFor({ country }),
});

/**
 * Finding is a round of questions like the other games', with a mode of its own per country, so
 * a round left in one is never gone on with in the other. Not in the registry: these ids are in
 * no URL and on no board of the countries' games.
 */
const FIND_MODES: Readonly<Record<AreaCountry, string>> = {
  no: 'find-county',
  us: 'find-state',
};
export const findModeId = (country: AreaCountry) => FIND_MODES[country];

/** The country of a round of finding; undefined for every other mode. */
export function areaOfMode(modeId: string | undefined): AreaCountry | undefined {
  if (modeId === FIND_MODES.no) return 'no';
  return modeId === FIND_MODES.us ? 'us' : undefined;
}

/** A round of finding: every county or state once. */
export const areaRoundConfig = (country: AreaCountry): RoundConfig => ({
  ...defaultRoundConfig(findModeId(country), 'click'),
  questionCount: AREA_WORDS[country].count,
});

/** A game in short: "Norway · Fill the map". */
export const areaGameText = ({ country, game }: AreaSettings) =>
  `${AREA_WORDS[country].label} · ${areaGameLabel(country, game)}`;
