import type { CityLevel, LonLat } from '../../data/cities';
import type { ScaleSegment } from '../../ui/ScaleBar';
import type { CitySettings } from './cityGames';

/** A round of Find the city (ADR 0078): pure, and as it is kept in the tab. */

/** What a round is played by: a level's, or the player's own. */
export interface CityRules {
  /** Which cities are asked. */
  cities: CityLevel;
  /** How far from the marker a city may be and still be found. */
  km: number;
  tries: number;
  /** What a miss tells: how far off, or also which way. */
  tells: 'km' | 'direction';
  /** Whether the country can be shown after a miss. */
  hint: boolean;
}

export interface CityGuess {
  at: LonLat;
  /** To the city's edge; 0 inside it. */
  km: number;
}

/** What the player did with one city. */
export interface CityAnswer {
  guesses: readonly CityGuess[];
  /** Whether they had its country shown. */
  hinted: boolean;
}

export interface CityRound extends CitySettings {
  rules: CityRules;
  /** The cities asked, by name. */
  cities: readonly string[];
  /** Those answered, and the one on screen. */
  answers: readonly CityAnswer[];
  /** The city on screen; as many as there are cities once the round is over. */
  index: number;
}

const NOTHING: CityAnswer = { guesses: [], hinted: false };

export const newCityRound = (
  { region, choice }: CitySettings,
  rules: CityRules,
  cities: readonly string[],
): CityRound => ({ region, choice, rules, cities, answers: [], index: 0 });

export const answerAt = (round: CityRound, index: number): CityAnswer =>
  round.answers[index] ?? NOTHING;

export const isFound = ({ rules }: CityRound, { guesses }: CityAnswer) =>
  guesses.length > 0 && guesses[guesses.length - 1].km <= rules.km;

/** Found, or out of tries: the answer is shown. */
export const isAnswered = (round: CityRound, answer: CityAnswer) =>
  isFound(round, answer) || answer.guesses.length >= round.rules.tries;

export const isOver = (round: CityRound) => round.index >= round.cities.length;

/** Whether all its cities are in the game: after a new version one may be gone. */
export const fitsCities = (round: CityRound, cities: { has: (name: string) => boolean }) =>
  round.cities.every((name) => cities.has(name));

/** Whether there is something to go on with. */
export const isBegun = (round: CityRound) => round.index > 0 || round.answers.length > 0;

const withAnswer = (round: CityRound, answer: CityAnswer): CityRound => ({
  ...round,
  answers: [...round.answers.slice(0, round.index), answer],
});

export function withGuess(round: CityRound, guess: CityGuess): CityRound {
  const now = answerAt(round, round.index);
  if (isOver(round) || isAnswered(round, now)) return round;
  return withAnswer(round, { ...now, guesses: [...now.guesses, guess] });
}

export const withHint = (round: CityRound): CityRound =>
  withAnswer(round, { ...answerAt(round, round.index), hinted: true });

/** On to the next city, once this one is answered. */
export const nextCity = (round: CityRound): CityRound =>
  isAnswered(round, answerAt(round, round.index)) ? { ...round, index: round.index + 1 } : round;

export interface CityScore {
  found: number;
  /** All guesses made. They count before the km, or missing on purpose for the clue would pay. */
  tries: number;
  /** How far off the last guess for each city was, added up. */
  km: number;
}

export const kmOf = ({ guesses }: CityAnswer) => guesses.at(-1)?.km ?? 0;

export const scoreOf = (round: CityRound): CityScore => ({
  found: round.answers.filter((answer) => isFound(round, answer)).length,
  tries: round.answers.reduce((sum, { guesses }) => sum + guesses.length, 0),
  km: Math.round(round.answers.reduce((sum, answer) => sum + kmOf(answer), 0)),
});

/** By the server's rule for bests: the most found, then the fewest tries, then the fewest km. */
export const isBetterScore = (a: CityScore, b: CityScore) =>
  (b.found - a.found || a.tries - b.tries || a.km - b.km) < 0;

/** The round's scale bar. */
export const segmentsOf = (round: CityRound): ScaleSegment[] =>
  round.cities.map((_, i) => {
    const answer = answerAt(round, i);
    if (isAnswered(round, answer)) return isFound(round, answer) ? 'right' : 'wrong';
    return i === round.index ? 'current' : 'upcoming';
  });
