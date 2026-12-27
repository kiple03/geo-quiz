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

/** Find it, like "Find the country" but asking every place once; and Fill the map. */
export type AreaGame = 'find' | 'fill';
export const AREA_GAMES: readonly { value: AreaGame; label: string }[] = [
  { value: 'find', label: 'Find it' },
  { value: 'fill', label: 'Fill the map' },
];

/** The countries in words, Norway first, and how many places each has (as in its data). */
export const AREA_WORDS: Readonly<
  Record<AreaCountry, { label: string; one: string; many: string; count: number }>
> = {
  no: { label: 'Norway', one: 'county', many: 'counties', count: 15 },
  us: { label: 'United States', one: 'state', many: 'states', count: 50 },
};
export const AREA_COUNTRY_OPTIONS = (['no', 'us'] as const).map((value) => ({
  value,
  label: AREA_WORDS[value].label,
}));

export interface AreaSettings {
  country: AreaCountry;
  game: AreaGame;
}

/** The settings in the URL (`?country=us&game=find`); left out: Norway, Fill the map. */
export function areaSettingsFromSearch(params: URLSearchParams): AreaSettings {
  return {
    country: params.get('country')?.trim().toLowerCase() === 'us' ? 'us' : 'no',
    game: params.get('game')?.trim().toLowerCase() === 'find' ? 'find' : 'fill',
  };
}

export function areaSearchFor({ country, game }: Partial<AreaSettings>): string {
  const params = new URLSearchParams();
  if (country === 'us') params.set('country', country);
  if (game === 'find') params.set('game', game);
  return params.toString();
}

/**
 * Find it is a round of questions like the other games', with a mode of its own per country, so
 * a round left in one is never gone on with in the other. Not in the registry: these ids are in
 * no URL and on no board of the countries' games.
 */
const FIND_MODES: Readonly<Record<AreaCountry, string>> = {
  no: 'find-county',
  us: 'find-state',
};
export const findModeId = (country: AreaCountry) => FIND_MODES[country];

/** The country of a Find it round; undefined for every other mode. */
export function areaOfMode(modeId: string | undefined): AreaCountry | undefined {
  if (modeId === FIND_MODES.no) return 'no';
  return modeId === FIND_MODES.us ? 'us' : undefined;
}

/** A round of Find it: every county or state once. */
export const areaRoundConfig = (country: AreaCountry): RoundConfig => ({
  ...defaultRoundConfig(findModeId(country), 'click'),
  questionCount: AREA_WORDS[country].count,
});

/** A game in short: "Norway · Fill the map". */
export const areaGameText = ({ country, game }: AreaSettings) =>
  `${AREA_WORDS[country].label} · ${AREA_GAMES.find(({ value }) => value === game)!.label}`;
