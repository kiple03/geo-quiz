import { JOURNEY_LENGTHS, type JourneyLength } from '../../data/overlandResults';

/** Overland's id and settings (ADR 0080). In no file that loads a screen: `games.ts` reads it. */
export const OVERLAND_ID = 'overland';
export const OVERLAND_TITLE = 'Overland';

export const LENGTH_LABELS: Readonly<Record<JourneyLength, string>> = {
  short: 'Short',
  medium: 'Medium',
  long: 'Long',
};

/** For a `ChipPicker`. */
export const LENGTH_OPTIONS = JOURNEY_LENGTHS.map((value) => ({
  value,
  label: LENGTH_LABELS[value],
}));

const DEFAULT: JourneyLength = 'medium';
/** `length=long`; left out for medium. */
const LENGTH_PARAM = 'length';

/** The length in the URL; a bad value is ignored, so a broken link still starts a journey. */
export function lengthFrom(params: URLSearchParams): JourneyLength {
  const value = params.get(LENGTH_PARAM)?.trim().toLowerCase();
  return JOURNEY_LENGTHS.find((length) => length === value) ?? DEFAULT;
}

/** The search params for a length, without "?"; empty for medium. */
export const overlandSearchFor = (length: JourneyLength): string =>
  length === DEFAULT ? '' : new URLSearchParams({ [LENGTH_PARAM]: length }).toString();

/** The parts of a title: "Overland · Medium". */
export const overlandTitleParts = (length: JourneyLength): string[] => [
  OVERLAND_TITLE,
  LENGTH_LABELS[length],
];

/** "perfect route", "2 extra": how good a journey was. */
export const extraText = (extra: number) => (extra <= 0 ? 'perfect route' : `${extra} extra`);

/** "1 country", "3 countries". */
export const countriesText = (n: number) => `${n} ${n === 1 ? 'country' : 'countries'}`;
