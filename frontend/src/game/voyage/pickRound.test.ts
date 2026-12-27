import countriesRaw from '../../../public/data/countries.json?raw';
import { createGameData } from '../../data/load';
import { parseCountries } from '../../data/validate';
import type { VoyageQuestion } from '../../data/voyage';
import { pickVoyageRound } from './pickRound';

const data = createGameData(parseCountries(JSON.parse(countriesRaw)));

const ROUTE = ['KEN', 'BHS', 'CHE', 'NRU', 'NOR', 'JPN', 'PER', 'FJI'];

/** The same numbers every run. */
function numbers(seed: number) {
  let n = seed;
  return () => {
    n = (n * 16_807) % 2_147_483_647;
    return n / 2_147_483_647;
  };
}

function weeks(stormy: boolean): VoyageQuestion[][] {
  const rounds: VoyageQuestion[][] = [];
  const rng = numbers(stormy ? 11 : 7);
  for (const countryId of ROUTE) {
    rounds.push(pickVoyageRound(data, { countryId, stormy, before: rounds }, rng));
  }
  return rounds;
}

describe('a day’s round of the Daily voyage (ADR 0068)', () => {
  it('has two of each game, the last two typed, and ends in the day’s country', () => {
    const rounds = weeks(false);
    expect(rounds.map((round) => round[9].targetId)).toEqual(ROUTE);
    for (const round of rounds) {
      const games = round.map(({ modeId }) => modeId).sort();
      expect(games).toEqual(
        ['capital', 'capital-country', 'flag-name', 'flag-pick', 'map-click'].flatMap((id) => [
          id,
          id,
        ]),
      );
      expect(round.slice(-2).map(({ method }) => method)).toEqual(['type', 'type']);
      expect(round.slice(0, -2).some(({ method }) => method === 'type')).toBe(false);
      for (const { method, targetId, options } of round) {
        if (method === 'pick') {
          expect(new Set(options).size).toBe(4);
          expect(options).toContain(targetId);
        } else {
          expect(options).toBeUndefined();
        }
      }
    }
  });

  it('asks about every continent, and about no country twice', () => {
    for (const round of [...weeks(false), ...weeks(true)]) {
      expect(new Set(round.map(({ targetId }) => targetId)).size).toBe(10);
      const asked = round.map(({ targetId }) => data.countriesById.get(targetId)!);
      expect(new Set(asked.map(({ region }) => region)).size).toBe(5);
      expect(asked.every(({ isCountry }) => isCountry)).toBe(true);
    }
  });

  it('is all typed on a stormy day', () => {
    for (const round of weeks(true)) {
      expect(round.every(({ method }) => method === 'type')).toBe(true);
      expect(round.some(({ modeId }) => modeId === 'flag-pick')).toBe(false);
    }
  });

  it('doesn’t ask a game’s question again soon', () => {
    const asked = weeks(false).flatMap((round) =>
      round.slice(0, -1).map(({ modeId, targetId }) => `${modeId} ${targetId}`),
    );
    expect(new Set(asked).size).toBe(asked.length);
  });
});
