import { geoDistance } from 'd3-geo';
import type { Country } from '../../data/types';
import { pickRandom, shuffle, type Rng } from '../engine/random';
import type { Question, RoundConfig } from '../engine/types';

/** Options per multiple-choice question: the right one and three wrong ones. */
export const DEFAULT_OPTION_COUNT = 4;

/**
 * Wrong options are drawn from at least this many nearby countries, so they vary from
 * round to round also where few are close (ADR 0039).
 */
const NEARBY_AT_LEAST = 6;
/** How much likelier a land neighbour is drawn than another nearby country. */
const NEIGHBOUR_WEIGHT = 2;

export interface ChoiceSettings {
  /** Countries the wrong options come from, e.g. every country that has a capital. */
  candidates: readonly Country[];
  /**
   * What an option shows, e.g. a capital. No two options in a question show the same
   * label (Jamaica and Norfolk Island both have Kingston), so the player can always tell
   * them apart; the answer is still checked by country id.
   */
  labelOf: (country: Country) => string;
  /**
   * Optional: two countries that must never be options in the same question, even
   * with different labels, e.g. flags that look the same (Chad and Romania).
   */
  conflicts?: (a: Country, b: Country) => boolean;
  optionCount?: number;
}

/**
 * What two labels must differ in to count as different: not case, accents, spaces or
 * punctuation. So "George Town" (Cayman Islands) and "Georgetown" (Guyana) are the same
 * label, and never two options in one question.
 */
export const labelKey = (label: string): string =>
  label
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

/**
 * `GameMode.isCorrect` for options that are country ids: right if it is the asked
 * country, never by the text shown (Kingston is Jamaica's and Norfolk Island's).
 */
export const isTargetAnswer = (question: Question, answer: string) => answer === question.targetId;

/**
 * Multiple-choice questions for `GameMode.buildQuestions`: `config.questionCount`
 * countries from the (already filtered) pool, each with options that are country ids,
 * in random order. Shared by both capital modes and both flag modes (ADR 0007). A round
 * without territories doesn't offer them either (ADR 0039).
 */
export function buildChoiceQuestions(
  pool: readonly Country[],
  config: RoundConfig,
  rng: Rng,
  settings: ChoiceSettings,
): Question[] {
  const candidates = config.territories
    ? settings.candidates
    : settings.candidates.filter((country) => country.isCountry);
  return pickRandom(pool, config.questionCount, rng).map((target) => ({
    targetId: target.id,
    options: pickOptions(target, { ...settings, candidates }, rng),
  }));
}

/**
 * `from` in the order wrong options are taken (ADR 0039): first the nearby countries, in
 * random order (a weighted draw: land neighbours come up more), then the rest by
 * distance. Nearby are the land neighbours and the target's subregion, topped up with the
 * closest others to `NEARBY_AT_LEAST`. Always taking the closest would give the same
 * options every time, and the answer away: it would be the country in the middle.
 */
function nearbyFirst(target: Country, from: readonly Country[], rng: Rng): Country[] {
  const neighbours = new Set(target.borders);
  const isNear = (c: Country) =>
    neighbours.has(c.id) || (c.subregion !== '' && c.subregion === target.subregion);
  const distance = new Map(from.map((c) => [c, distanceBetween(target, c)]));
  const byDistance = (a: Country, b: Country) => distance.get(a)! - distance.get(b)!;

  const near = from.filter(isNear);
  const others = from.filter((c) => !isNear(c)).sort(byDistance);
  near.push(...others.splice(0, Math.max(0, NEARBY_AT_LEAST - near.length)));

  // Each gets a random number, lower the larger its weight, and the lowest go first.
  const draw = new Map(
    near.map((c) => [c, -Math.log(1 - rng()) / (neighbours.has(c.id) ? NEIGHBOUR_WEIGHT : 1)]),
  );
  return [...near.sort((a, b) => draw.get(a)! - draw.get(b)!), ...others];
}

/** Between the countries' centres, on the globe (radians). */
const distanceBetween = ({ latlng: [latA, lonA] }: Country, { latlng: [latB, lonB] }: Country) =>
  geoDistance([lonA, latA], [lonB, latB]);

/**
 * The target plus wrong options, shuffled. Wrong options come from the target's region,
 * the countries near it first (`nearbyFirst`); only if the region runs out are the rest
 * topped up from other regions, so a question can then mix regions. Every region the menu
 * offers has enough. Fewer options only if there are not enough candidates with distinct
 * labels and no conflicts.
 */
export function pickOptions(
  target: Country,
  {
    candidates,
    labelOf,
    conflicts = () => false,
    optionCount = DEFAULT_OPTION_COUNT,
  }: ChoiceSettings,
  rng: Rng,
): string[] {
  const key = (country: Country) => labelKey(labelOf(country));
  const chosen = [target];
  const labels = new Set([key(target)]);
  // What could never be an option goes first, so it doesn't count as a nearby country.
  const possible = candidates.filter(
    (c) => c.id !== target.id && key(c) !== key(target) && !conflicts(target, c),
  );
  const sameRegion = possible.filter((c) => c.region === target.region);
  const elsewhere = possible.filter((c) => c.region !== target.region);

  for (const candidate of [
    ...nearbyFirst(target, sameRegion, rng),
    ...nearbyFirst(target, elsewhere, rng),
  ]) {
    if (chosen.length >= optionCount) break;
    const label = key(candidate);
    if (labels.has(label)) continue;
    if (chosen.some((option) => conflicts(option, candidate))) continue;
    chosen.push(candidate);
    labels.add(label);
  }
  return shuffle(
    chosen.map((country) => country.id),
    rng,
  );
}
