import type { GameData } from '../../data/load';
import type { VoyageQuestion } from '../../data/voyage';
import { shuffle, type Rng } from '../engine/random';
import { defaultRoundConfig } from '../engine/types';
import { findGameMode } from '../modes/registry';
import type { GameMode } from '../modes/types';
import { applyRoundFilters } from '../setup';

/**
 * Picks the ten questions of a day of the Daily voyage (ADR 0068). Only `voyage-rounds.mjs`
 * uses it, when a voyage is made: the browser gets the questions from the server, so nobody
 * can work out a day to come.
 */
/**
 * The games of a round, by mode, and how often each comes: ten questions together. A list of its
 * own (ADR 0074), so that a new game doesn't change the voyage.
 */
const TIMES: Readonly<Record<string, number>> = {
  'map-click': 2,
  capital: 2,
  'capital-country': 2,
  'flag-name': 2,
  'flag-pick': 2,
};
/** The last questions are typed on any day, on a stormy one all of them. */
const TYPED_LAST = 2;
/** A game doesn't ask about a country again for so many days. */
export const REST_DAYS = 21;
/** On a stormy day this game's questions are asked by the other: a flag can't be typed. */
const TYPED_INSTEAD: Readonly<Record<string, string>> = { 'flag-pick': 'flag-name' };

const canType = (modeId: string) => findGameMode(modeId)!.answerMethods.includes('type');

/** The countries a game can ask about: no territories, as the whole voyage. */
const poolOf = (mode: GameMode, data: GameData) =>
  applyRoundFilters(mode.questionPool(data), defaultRoundConfig(mode.id, mode.answerMethods[0]));

export interface DaySettings {
  /** The day's country: the last question is about it. */
  countryId: string;
  stormy: boolean;
  /** The rounds of the days before, the last one last. */
  before: readonly (readonly VoyageQuestion[])[];
}

/** Every continent is in the round, no country twice. */
export function pickVoyageRound(data: GameData, day: DaySettings, rng: Rng): VoyageQuestion[] {
  const { countryId, stormy, before } = day;
  const recent = new Set(
    before.slice(-REST_DAYS).flatMap((round) => round.map((q) => `${q.modeId} ${q.targetId}`)),
  );
  const regions = new Set(data.countries.filter((c) => c.isCountry).map((c) => c.region));
  const games = Object.entries(TIMES).flatMap(([id, times]) =>
    Array.from({ length: times }, () => (stormy ? (TYPED_INSTEAD[id] ?? id) : id)),
  );

  // Drawn again until it fits all the rules; most draws fail only for a continent left out.
  for (let tries = 0; tries < 10_000; tries++) {
    const order = shuffle(games, rng);
    const last = order.at(-1)!;
    if (!order.slice(-TYPED_LAST).every(canType)) continue;
    if (!poolOf(findGameMode(last)!, data).some(({ id }) => id === countryId)) continue;

    const targets = [countryId];
    for (const modeId of order.slice(0, -1)) {
      const pool = poolOf(findGameMode(modeId)!, data).filter(
        ({ id }) => !targets.includes(id) && !recent.has(`${modeId} ${id}`),
      );
      if (pool.length === 0) throw new Error(`${modeId} has no country left to ask about`);
      targets.push(pool[Math.floor(rng() * pool.length)].id);
    }
    targets.push(targets.shift()!);
    const seen = new Set(targets.map((id) => data.countriesById.get(id)?.region));
    if ([...regions].some((region) => !seen.has(region))) continue;

    return order.map((modeId, i) => {
      const typed = stormy || i >= order.length - TYPED_LAST;
      return ask(findGameMode(modeId)!, targets[i], typed, data, rng);
    });
  }
  throw new Error(`No round could be made for ${countryId}`);
}

/** One question, its options drawn by the game's own rules. */
function ask(
  mode: GameMode,
  targetId: string,
  typed: boolean,
  data: GameData,
  rng: Rng,
): VoyageQuestion {
  const method = typed ? 'type' : mode.answerMethods[0];
  const question: VoyageQuestion = { modeId: mode.id, method, targetId };
  if (method !== 'pick') return question;
  const config = { ...defaultRoundConfig(mode.id, method), questionCount: 1 };
  const [{ options }] = mode.buildQuestions!(
    [data.countriesById.get(targetId)!],
    config,
    data,
    rng,
  );
  return { ...question, options };
}
