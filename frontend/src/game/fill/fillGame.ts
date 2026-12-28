/**
 * Fill the map (ADRs 0044, 0047): the player types every country they can think of, in any
 * order. Pure, no React: what a typed text means, the clock, the result.
 */
import type { AreaCountry } from '../../data/areas';
import type { Country } from '../../data/types';
import { countryNames } from '../typing/names';
import { typedKey } from '../typing/typedKey';
import { allowedTypos, soundKey, typosBetween } from './spelling';

/**
 * How long a name that begins another one waits before it counts, ms (ADR 0044): long enough
 * for a slow typist's next letter ("us", "uk" of Ukraine). Enter counts it at once.
 */
export const WAIT_MS = 2000;

/** The pause after which a close spelling is hinted at, ms: it counts nothing, so it is short. */
export const HINT_MS = 800;

/**
 * Countries are never found closer together than this, ms of playing time: no name can be
 * typed faster. The server refuses a result with two closer (ADR 0047).
 */
export const MIN_GAP_MS = 250;

/**
 * Where the game is played: one region (a `Country.region`) or the whole world (null); or a
 * country's counties or states (ADR 0069), then with no region and never hard.
 */
export interface FillSettings {
  region: string | null;
  hard: boolean;
  country?: AreaCountry;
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

/**
 * Whether a game left earlier can still be finished: not one begun before its region changed
 * size (ADR 0050).
 */
export const canGoOnWithFill = (game: FillGame, countries: readonly Country[]): boolean =>
  game.total === areaCountries(countries, game.region).length;

export function newFillGame(settings: FillSettings, total: number): FillGame {
  return { ...settings, total, found: [], clock: { kind: 'idle' } };
}

/** A game with this clock: Overland has it too (ADR 0080). */
interface Clocked {
  clock: FillClock;
  end?: unknown;
}

/** The time on the clock, ms. */
export function playingMs(game: Clocked, now: number): number {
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
export function pauseClock<G extends Clocked>(game: G, now: number): G {
  if (game.clock.kind !== 'running') return game;
  return { ...game, clock: { kind: 'stopped', ms: playingMs(game, now) } };
}

/** Runs the clock again as soon as the player is back, if it had started. */
export function resumeClock<G extends Clocked>(game: G, now: number): G {
  if (game.clock.kind !== 'stopped' || game.end) return game;
  return { ...game, clock: { kind: 'running', since: now, before: game.clock.ms } };
}

/** Every name that counts, by its typed key, and the countries of the area. */
export interface NameIndex {
  /** Every place's names (territories too, and countries outside the region). */
  byKey: ReadonlyMap<string, Country>;
  /** The same names, with how they sound (`soundKey`), for a close spelling. */
  names: readonly { key: string; sound: string; name: string; country: Country }[];
  /** The names of the area's countries, for the waiting rule. */
  areaNames: readonly { key: string; id: string }[];
  /** The area's country ids. */
  area: ReadonlySet<string>;
}

export function nameIndex(countries: readonly Country[], region: string | null): NameIndex {
  const byKey = new Map<string, Country>();
  const names = new Map<string, NameIndex['names'][number]>();
  for (const country of countries) {
    for (const name of countryNames(country)) {
      const key = typedKey(name);
      if (!key) continue;
      byKey.set(key, country);
      names.set(key, { key, sound: soundKey(key), name, country });
    }
  }
  const inArea = areaCountries(countries, region);
  const areaNames = inArea.flatMap((country) =>
    [...new Set(countryNames(country).map(typedKey))]
      .filter(Boolean)
      .map((key) => ({ key, id: country.id })),
  );
  return {
    byKey,
    names: [...names.values()],
    areaNames,
    area: new Set(inArea.map((c) => c.id)),
  };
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

/** Names this short (US, UK, UAE) may begin a name in another language or spelling. */
const SHORT_NAME = 3;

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
  // A county's Sámi name often begins with the Norwegian one (Troms, Tromssa), which must not
  // cost it two seconds: only another place's name is waited for there (ADR 0069).
  const longer = index.areaNames.some(
    (name) =>
      name.key.length > key.length &&
      name.key.startsWith(key) &&
      !found.has(name.id) &&
      !(game.country && name.id === country.id),
  );
  if (longer && !final) return { kind: 'wait' };
  const typed = meaningOf(country, index, found);
  // A name that wins nothing never interrupts a longer one, whatever that is: "us" on the
  // Asia map may go on to "USA", or to "Usbekistan" (issue #138).
  if (typed.kind !== 'found' && !final) {
    const begins =
      key.length <= SHORT_NAME ||
      index.names.some((name) => name.key.length > key.length && name.key.startsWith(key));
    if (begins) return { kind: 'wait' };
  }
  return typed;
}

/** What naming `country` means in the game. */
function meaningOf(country: Country, index: NameIndex, found: ReadonlySet<string>): Typed {
  if (!country.isCountry) return { kind: 'territory', country };
  if (!index.area.has(country.id)) return { kind: 'elsewhere', country };
  if (found.has(country.id)) return { kind: 'already', country };
  return { kind: 'found', country };
}

/**
 * What a text that is no name comes close to: "Azherbaijan" (issue #138), and how it is
 * spelled. Never counts by itself: the player gets the spelling. Nothing when it is as close to two places (Slovania), for short names (Iran, Iraq),
 * and for a name that only isn't finished ("azerbaij"), or it would be typed for the player.
 */
export function readClose(
  game: FillGame,
  index: NameIndex,
  text: string,
): { typed: Typed; spelling: string } | undefined {
  const key = typedKey(text);
  const sound = soundKey(key);
  const allowed = allowedTypos(sound);
  if (index.byKey.has(key) || allowed === 0) return undefined;
  let least = allowed + 1;
  let closest: NameIndex['names'][number] | undefined;
  for (const name of index.names) {
    if (allowedTypos(name.sound) === 0) continue;
    if (name.key.startsWith(key)) return undefined;
    const typos = typosBetween(sound, name.sound);
    if (typos < least) {
      least = typos;
      closest = name;
    } else if (typos === least && closest?.country !== name.country) closest = undefined;
  }
  if (!closest) return undefined;
  const typed = meaningOf(closest.country, index, new Set(game.found.map((f) => f.id)));
  return { typed, spelling: closest.name };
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

/**
 * Ends the game: the clock stops where it is (never before the last country found). It never
 * ends sooner after its start than the time on the clock, or the server would refuse it: the
 * last country may count a little late (`MIN_GAP_MS`), and a computer's clock may be set back.
 */
export function finish(
  game: FillGame,
  end: 'full' | 'gave-up',
  now: number,
  wallClock = Date.now(),
): FillGame {
  if (game.end) return game;
  const lastAt = game.found.at(-1)?.atMs ?? 0;
  const ms = Math.max(Math.round(playingMs(game, now)), lastAt);
  const startedAt = game.startedAt ?? wallClock;
  return {
    ...game,
    clock: { kind: 'stopped', ms },
    startedAt,
    finishedAt: Math.max(wallClock, startedAt + ms),
    end,
  };
}

/** The game's time once over, ms. */
export const durationOf = (game: FillGame): number => playingMs(game, 0);
