import { CITY_LEVELS, type CityLevel } from '../../data/cities';
import { findRegionByName, findRegionBySlug } from '../regions';

/** Find the city's ids and settings (ADR 0078). In no file that loads a screen: `games.ts` reads it. */
export const CITIES_ID = 'find-the-city';
export const CITIES_TITLE = 'Find the city';

/** What the start screen offers: a level, or rules of the player's own. */
export type CityChoice = CityLevel | 'custom';
export const CITY_CHOICES: readonly CityChoice[] = [...CITY_LEVELS, 'custom'];

export const CHOICE_LABELS: Readonly<Record<CityChoice, string>> = {
  easy: 'Easy',
  hard: 'Hard',
  extreme: 'Extreme',
  custom: 'Custom',
};

export interface CitySettings {
  /** A `Country.region` value; null for the whole world. */
  region: string | null;
  choice: CityChoice;
}

const REGION_PARAM = 'region';
/** `level=hard`; left out for easy. */
const LEVEL_PARAM = 'level';

/** The settings in the URL. Bad values are ignored, so a broken link still starts a round. */
export function citySettingsFrom(params: URLSearchParams): CitySettings {
  const region = findRegionBySlug(params.get(REGION_PARAM) ?? '')?.name ?? null;
  const level = params.get(LEVEL_PARAM)?.trim().toLowerCase();
  return { region, choice: CITY_CHOICES.find((choice) => choice === level) ?? 'easy' };
}

/** The search params for these settings, without "?"; empty for the whole world, easy. */
export function citySearchFor({ region, choice }: CitySettings): string {
  const params = new URLSearchParams();
  const found = region ? findRegionByName(region) : undefined;
  if (found) params.set(REGION_PARAM, found.slug);
  if (choice !== 'easy') params.set(LEVEL_PARAM, choice);
  return params.toString();
}

export const sameCitySettings = (a: CitySettings, b: CitySettings) =>
  a.region === b.region && a.choice === b.choice;

/** "Whole world", "Europe". */
export const cityAreaLabel = ({ region }: Pick<CitySettings, 'region'>) =>
  region ? (findRegionByName(region)?.label ?? region) : 'Whole world';

/** The parts of a title: "Find the city · Europe · Hard". */
export const cityTitleParts = (settings: CitySettings): string[] => [
  CITIES_TITLE,
  ...(settings.region ? [cityAreaLabel(settings)] : []),
  CHOICE_LABELS[settings.choice],
];
