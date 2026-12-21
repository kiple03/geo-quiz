/**
 * Fill the map (ADRs 0044, 0047): the player types every country they can think of, in any
 * order. Pure, no React: what a typed text means, the clock, the result.
 */
import type { Country } from '../../data/types';
import { countryNames } from '../typing/names';
import { typedKey } from '../typing/typedKey';

/** How long a name that begins another one waits before it counts, ms (ADR 0044). */
export const WAIT_MS = 800;

/**
 * Countries are never found closer together than this, ms of playing time: no name can be
 * typed faster. The server refuses a result with two closer (ADR 0047).
 */
export const MIN_GAP_MS = 250;

/** Where the game is played: one region (a `Country.region`) or the whole world (null). */
export interface FillSettings {
  region: string | null;
  hard: boolean;
}

/** A country found, `atMs` after the clock started (playing time, time away left out). */
export interface FoundCountry {
  id: string;
  atMs: number;
}

/**
 * The clock (ADR 0044): idle until the first letter, then running; stopped while the
 * player is away, and when the game ends.
 */
export type FillClock =
  | { kind: 'idle' }
  | { kind: 'running'; since: number; before: number }
  | { kind: 'stopped'; ms: number };

export interface FillGame extends FillSettings {
  /** How many countries the area has. */
  total: number;
  found: FoundCountry[];
  clock: FillClock;
  /** When the first letter was typed, `Date.now()`; undefined before. */
  startedAt?: number;
  /** When the game ended; set with `end`. */
  finishedAt?: number;
  /** How it ended: the whole map, or "Give up". Undefined while playing. */
  end?: 'full' | 'gave-up';
}

/** The countries of an area: `isCountry`, in the region if there is one. */
export function areaCountries(countries: readonly Country[], region: string | null): Country[] {
  return countries.filter((c) => c.isCountry && (region === null || c.region === region));
}

export function newFillGame(settings: FillSettings, total: number): FillGame {
  return { ...settings, total, found: [], clock: { kind: 'idle' } };
}

/** The time on the clock, ms. */
export function playingMs(game: FillGame, now: number): number {
  const { clock } = game;
  if (clock.kind === 'idle') return 0;
  if (clock.kind === 'stopped') return clock.ms;
  return clock.before + Math.max(0, now - clock.since);
}

/** Starts the clock at the first letter; does nothing once started. */
export function startClock(game: FillGame, now: number, wallClock = Date.now()): FillGame {
  if (game.clock.kind !== 'idle' || game.end) return game;
  return { ...game, clock: { kind: 'running', since: now, before: 0 }, startedAt: wallClock };
}

/** Stops the clock while the player is away (ADR 0029). */
export function pauseClock(game: FillGame, now: number): FillGame {
  if (game.clock.kind !== 'running') return game;
  return { ...game, clock: { kind: 'stopped', ms: playingMs(game, now) } };
}

/** Runs the clock again as soon as the player is back, if it had started. */
export function resumeClock(game: FillGame, now: number): FillGame {
  if (game.clock.kind !== 'stopped' || game.end) return game;
  return { ...game, clock: { kind: 'running', since: now, before: game.clock.ms } };
}

/** Every name that counts, by its typed key, and the countries of the area. */
export interface NameIndex {
  /** Every place's names (territories too, and countries outside the region). */
  byKey: ReadonlyMap<string, Country>;
  /** The names of the area's countries, for the waiting rule. */
  areaNames: readonly { key: string; id: string }[];
  /** The area's country ids. */
  area: ReadonlySet<string>;
}

export function nameIndex(countries: readonly Country[], region: string | null): NameIndex {
  const byKey = new Map<string, Country>();
  for (const country of countries) {
    for (const name of countryNames(country)) {
      const key = typedKey(name);
      if (key) byKey.set(key, country);
    }
  }
  const inArea = areaCountries(countries, region);
  const areaNames = inArea.flatMap((country) =>
    [...new Set(countryNames(country).map(typedKey))]
      .filter(Boolean)
      .map((key) => ({ key, id: country.id })),
  );
  return { byKey, areaNames, area: new Set(inArea.map((c) => c.id)) };
}

/** What a typed text means. */
export type Typed =
  /** Not a name (yet): keep typing. */
  | { kind: 'none' }
  /** A name, but a longer one that could still count begins with it: wait (ADR 0044). */
  | { kind: 'wait' }
  | { kind: 'found'; country: Country }
  | { kind: 'already'; country: Country }
  | { kind: 'territory'; country: Country }
  /** A country, but not in the game's region. */
  | { kind: 'elsewhere'; country: Country };

/**
 * What `text` means now. `final` is Enter or the pause after a waiting name: then a name
 * counts even if a longer one begins with it.
 */
export function readTyped(game: FillGame, index: NameIndex, text: string, final: boolean): Typed {
  const key = typedKey(text);
  const country = key ? index.byKey.get(key) : undefined;
  if (!country) return { kind: 'none' };
  const found = new Set(game.found.map((f) => f.id));
  // A longer name of a country still to find begins with it: Niger (Nigeria), Bosnia
  // (Bosnia and Herzegovina). Found ones don't count, so Niger waits for nothing once
  // Nigeria is found, and nothing happens at "niger" while Nigeria is being typed.
  const longer = index.areaNames.some(
    (name) => name.key.length > key.length && name.key.startsWith(key) && !found.has(name.id),
  );
  if (longer && !final) return { kind: 'wait' };
  if (!country.isCountry) return { kind: 'territory', country };
  if (!index.area.has(country.id)) return { kind: 'elsewhere', country };
  if (found.has(country.id)) return { kind: 'already', country };
  return { kind: 'found', country };
}

/**
 * Adds a country found `now`; the map is full with the last one. Never closer than
 * `MIN_GAP_MS` to the one before (a name typed at once after a waiting one).
 */
export function addFound(
  game: FillGame,
  id: string,
  now: number,
  wallClock = Date.now(),
): FillGame {
  if (game.end || game.found.some((f) => f.id === id)) return game;
  const started = startClock(game, now, wallClock);
  const last = started.found.at(-1)?.atMs ?? -MIN_GAP_MS;
  const atMs = Math.max(Math.round(playingMs(started, now)), last + MIN_GAP_MS);
  const next = { ...started, found: [...started.found, { id, atMs }] };
  if (next.found.length < next.total) return next;
  return finish(next, 'full', now, wallClock);
}

/** Ends the game: the clock stops where it is (never before the last country found). */
export function finish(
  game: FillGame,
  end: 'full' | 'gave-up',
  now: number,
  wallClock = Date.now(),
): FillGame {
  if (game.end) return game;
  const lastAt = game.found.at(-1)?.atMs ?? 0;
  const ms = Math.max(Math.round(playingMs(game, now)), lastAt);
  return {
    ...game,
    clock: { kind: 'stopped', ms },
    startedAt: game.startedAt ?? wallClock,
    finishedAt: wallClock,
    end,
  };
}

/** The game's time once over, ms. */
export const durationOf = (game: FillGame): number => playingMs(game, 0);

/** Found per region, for the region bars: region name → found. */
export function foundByRegion(
  game: FillGame,
  countriesById: ReadonlyMap<string, Country>,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { id } of game.found) {
    const region = countriesById.get(id)?.region;
    if (region) counts.set(region, (counts.get(region) ?? 0) + 1);
  }
  return counts;
}

/**
 * Orders results best first (ADR 0047): most found, then the time as shown (tenths of a
 * second), then the first saved. Negative if `a` is better.
 */
export function compareResults(
  a: { found: number; durationMs: number },
  b: { found: number; durationMs: number },
): number {
  return b.found - a.found || Math.round(a.durationMs / 100) - Math.round(b.durationMs / 100);
}
