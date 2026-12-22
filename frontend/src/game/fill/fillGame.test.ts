import countriesRaw from '../../../public/data/countries.json?raw';
import { isBetterFill } from '../../data/fillResults';
import { parseCountries } from '../../data/validate';
import {
  addFound,
  areaCountries,
  compareResults,
  durationOf,
  finish,
  MIN_GAP_MS,
  nameIndex,
  newFillGame,
  pauseClock,
  playingMs,
  readClose,
  readTyped,
  resumeClock,
  startClock,
  type FillGame,
} from './fillGame';

// The real data: the waiting names are worked out from it (ADR 0044).
const countries = parseCountries(JSON.parse(countriesRaw));
const world = nameIndex(countries, null);
const europe = nameIndex(countries, 'Europe');

const worldGame = (found: string[] = []): FillGame => {
  let game = newFillGame({ region: null, hard: false }, 197);
  found.forEach((id, i) => (game = addFound(game, id, i * 1000)));
  return game;
};
const read = (game: FillGame, text: string, final = false, index = world) => {
  const typed = readTyped(game, index, text, final);
  return 'country' in typed ? `${typed.kind} ${typed.country.id}` : typed.kind;
};

describe('the area', () => {
  it('has the counts of ADR 0044', () => {
    expect(areaCountries(countries, null)).toHaveLength(197);
    const counts = Object.fromEntries(
      ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania'].map((r) => [
        r,
        areaCountries(countries, r).length,
      ]),
    );
    expect(counts).toEqual({ Africa: 54, Americas: 35, Asia: 48, Europe: 46, Oceania: 14 });
  });
});

describe('typed names', () => {
  it('counts a name as soon as it is typed, with the spelling rule and other names', () => {
    expect(read(worldGame(), 'Norway')).toBe('found NOR');
    expect(read(worldGame(), 'turkey')).toBe('found TUR');
    expect(read(worldGame(), 'Côte d’Ivoire')).toBe('found CIV');
    expect(read(worldGame(), 'norw')).toBe('none');
  });

  it('waits on a name that begins a longer one still to find', () => {
    expect(read(worldGame(), 'niger')).toBe('wait');
    expect(read(worldGame(), 'niger', true)).toBe('found NER');
    expect(read(worldGame(), 'nigeria')).toBe('found NGA');
    expect(read(worldGame(), 'guinea')).toBe('wait');
    expect(read(worldGame(), 'dominica')).toBe('wait');
    expect(read(worldGame(), 'uk')).toBe('wait');
    expect(read(worldGame(), 'uk', true)).toBe('found GBR');
  });

  it('waits on a short name that begins the same country’s full name', () => {
    expect(read(worldGame(), 'bosnia')).toBe('wait');
    expect(read(worldGame(), 'bosnia', true)).toBe('found BIH');
    expect(read(worldGame(), 'trinidad')).toBe('wait');
    expect(read(worldGame(), 'bosnia and herzegovina')).toBe('found BIH');
  });

  it('says nothing at "niger" while Nigeria is typed after Niger was found', () => {
    expect(read(worldGame(['NER']), 'niger')).toBe('wait');
    expect(read(worldGame(['NER']), 'nigeria')).toBe('found NGA');
    expect(read(worldGame(['NER']), 'niger', true)).toBe('already NER');
  });

  it('doesn’t wait for a longer name already found', () => {
    expect(read(worldGame(['NGA']), 'niger')).toBe('found NER');
    expect(read(worldGame(['UKR']), 'uk')).toBe('found GBR');
  });

  it('knows a country already found and a territory', () => {
    expect(read(worldGame(['NOR']), 'norway')).toBe('already NOR');
    expect(read(worldGame(), 'greenland')).toBe('territory GRL');
  });

  it('knows a country outside the region', () => {
    const game = newFillGame({ region: 'Europe', hard: false }, 46);
    expect(read(game, 'japan', false, europe)).toBe('elsewhere JPN');
    expect(read(game, 'france', false, europe)).toBe('found FRA');
  });
});

describe('names that win nothing', () => {
  const asia = nameIndex(countries, 'Asia');
  const asiaGame = newFillGame({ region: 'Asia', hard: false }, 48);

  it('never interrupt a longer name (issue #138)', () => {
    expect(read(asiaGame, 'us', false, asia)).toBe('wait');
    expect(read(asiaGame, 'uk', false, asia)).toBe('wait');
    expect(read(asiaGame, 'niger', false, asia)).toBe('wait');
    expect(read(asiaGame, 'us', true, asia)).toBe('elsewhere USA');
    // Found already, and so is the longer one: still typed to the end.
    expect(read(worldGame(['NER', 'NGA']), 'niger')).toBe('wait');
  });
});

describe('a close spelling', () => {
  const close = (text: string, game = worldGame(), index = world) => {
    const typed = readClose(game, index, text)?.typed;
    return typed && 'country' in typed ? `${typed.kind} ${typed.country.id}` : 'none';
  };

  it('finds the country of a hard name', () => {
    expect(close('Azherbaijan')).toBe('found AZE');
    expect(close('Usbekistan')).toBe('found UZB');
    expect(close('Kirgistan')).toBe('found KGZ');
    expect(close('Philipines')).toBe('found PHL');
    expect(close('Lichtenstein')).toBe('found LIE');
    expect(close('Azherbaijan', worldGame(['AZE']))).toBe('already AZE');
  });

  it('gives the spelling of the name that was meant', () => {
    expect(readClose(worldGame(), world, 'Azherbaijan')?.spelling).toBe('Azerbaijan');
    expect(readClose(worldGame(), world, 'Swasiland')?.spelling).toBe('Swaziland');
  });

  it('gives nothing for short, unfinished or doubtful names', () => {
    expect(close('Irak')).toBe('none');
    expect(close('azerbaij')).toBe('none');
    expect(close('Slovania')).toBe('none');
    expect(close('Atlantis')).toBe('none');
  });

  it('never takes a name with one letter missing for another country', () => {
    const wrong = countries
      .filter((c) => c.isCountry)
      .flatMap((c) =>
        [...c.name].flatMap((_, i) => {
          const text = c.name.slice(0, i) + c.name.slice(i + 1);
          const typed = readClose(worldGame(), world, text)?.typed;
          return typed && 'country' in typed && typed.country.id !== c.id
            ? [`${c.name} without letter ${i + 1}: ${typed.country.name}`]
            : [];
        }),
      );
    // Holland, by its sound.
    expect(wrong).toEqual(['Poland without letter 1: Netherlands']);
  });
});

describe('the clock', () => {
  it('starts at the first letter and counts up', () => {
    let game = worldGame();
    expect(playingMs(game, 5000)).toBe(0);
    game = startClock(game, 1000, 50);
    expect(game.startedAt).toBe(50);
    expect(playingMs(game, 4000)).toBe(3000);
    // Only once.
    expect(startClock(game, 3000)).toBe(game);
  });

  it('leaves out the time away and runs again on return', () => {
    let game = startClock(worldGame(), 0);
    game = pauseClock(game, 10_000);
    expect(playingMs(game, 99_000)).toBe(10_000);
    game = resumeClock(game, 100_000);
    expect(playingMs(game, 105_000)).toBe(15_000);
  });

  it('stays idle after a return to a game not started', () => {
    const game = resumeClock(pauseClock(worldGame(), 1000), 2000);
    expect(game.clock.kind).toBe('idle');
  });

  it('stops at the end', () => {
    let game = startClock(worldGame(), 0);
    game = finish(game, 'gave-up', 7000);
    expect(durationOf(game)).toBe(7000);
    expect(resumeClock(game, 9000)).toBe(game);
  });
});

describe('the result', () => {
  it('records when each country was found, never closer than the least gap', () => {
    let game = startClock(worldGame(), 0);
    game = addFound(game, 'NOR', 2000);
    game = addFound(game, 'SWE', 2010);
    expect(game.found).toEqual([
      { id: 'NOR', atMs: 2000 },
      { id: 'SWE', atMs: 2000 + MIN_GAP_MS },
    ]);
    // Twice is once.
    expect(addFound(game, 'NOR', 3000)).toBe(game);
  });

  it('ends full with the last country', () => {
    let game = newFillGame({ region: 'Oceania', hard: true }, 2);
    game = addFound(game, 'AUS', 1000);
    expect(game.end).toBeUndefined();
    game = addFound(game, 'NZL', 4000);
    expect(game.end).toBe('full');
    expect(game.finishedAt).toBeDefined();
  });

  it('never ends sooner after its start than its time, as the server checks', () => {
    let game = newFillGame({ region: null, hard: false }, 2);
    game = addFound(game, 'NOR', 1000, 1000);
    game = addFound(game, 'SWE', 1100, 1100);
    expect(game.end).toBe('full');
    expect(durationOf(game)).toBe(MIN_GAP_MS);
    expect(game.finishedAt! - game.startedAt!).toBeGreaterThanOrEqual(durationOf(game));
  });

  it('ranks most found first, then the time as shown', () => {
    const results = [
      { found: 150, durationMs: 60_000 },
      { found: 171, durationMs: 900_000 },
      { found: 171, durationMs: 800_040 },
      { found: 171, durationMs: 800_000 },
    ];
    expect([...results].sort(compareResults)).toEqual([
      { found: 171, durationMs: 800_040 },
      { found: 171, durationMs: 800_000 },
      { found: 171, durationMs: 900_000 },
      { found: 150, durationMs: 60_000 },
    ]);
  });
});

describe('a better best', () => {
  it('has fewer countries missed, even with fewer found (ADR 0050)', () => {
    const before = { found: 46, total: 47, durationMs: 30_000 };
    expect(isBetterFill({ found: 46, total: 46, durationMs: 90_000 }, before)).toBe(true);
    expect(isBetterFill({ found: 45, total: 46, durationMs: 90_000 }, before)).toBe(false);
  });
});
