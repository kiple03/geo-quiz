import { freshVisit } from '../app/pageScroll';
import type { FillPlace, SavedFill } from '../data/fillResults';
import type { GlobeChanges } from '../data/progress';
import type { JourneyLength } from '../data/overlandResults';
import type { BoardPlace, SettingsBest } from '../data/rounds';
import { sameCitySettings, type CitySettings } from './cities/cityGames';
import type { CityRound, CityScore } from './cities/cityRound';
import type { RoundConfig, RoundResult } from './engine/types';
import type { FillGame, FillSettings } from './fill/fillGame';
import { sameSettings as sameFillSettings } from './fill/fillSettings';
import type { Journey } from './overland/journey';
import { ownedBy, parseRoundResult, sameSettings } from './pendingRound';

/**
 * The results last shown in this tab (ADR 0052), so Back and a reload show them again
 * instead of starting a new round. Apart from the slots for going on with a round and for
 * saving one after a login (`pendingRound`, `fill/keptGame`). They belong to the history
 * entries they were shown on: the same address opened anew starts a new round. The next
 * results replace them, and a new round drops them.
 */
interface Shown {
  /** The history entries (`location.key`) that show them: two after logging in to save. */
  entries: string[];
  /** The id they are saved under. */
  id: string;
  /** Whose they are, if known: never shown to someone else. */
  owner?: string;
}

export interface ShownRound extends Shown {
  kind: 'round';
  result: RoundResult;
  /** The player's best before this round, for "New best". */
  before?: SettingsBest;
  /** Set once saved, so it isn't saved again; with what it changed on the globe (ADR 0057). */
  saved?: { place: BoardPlace | null; globe?: GlobeChanges | null };
}

export interface ShownMap extends Shown {
  kind: 'map';
  game: FillGame;
  before?: SavedFill;
  saved?: { place: FillPlace | null };
}

export interface ShownCities extends Shown {
  kind: 'cities';
  round: CityRound;
  before?: CityScore;
  saved?: true;
}

export interface ShownJourney extends Shown {
  kind: 'journey';
  round: Journey;
  saved?: true;
}

type ShownResults = ShownRound | ShownMap | ShownCities | ShownJourney;

const KEY = 'geo-quiz.shownResults';
/** Up when what is kept no longer reads the same, e.g. a place on a board that is gone. */
const VERSION = 2;
/** The key of the first entry of every visit, which therefore names none by itself. */
const FIRST_ENTRY = 'default';
/** Whether results were shown since the page was loaded. */
let shownHere = false;

function read(): ShownResults | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as
      (Partial<ShownResults> & { version?: number }) | null;
    if (value?.version !== VERSION || !Array.isArray(value.entries)) return undefined;
    if (value.kind === 'round') {
      const result = parseRoundResult(value.result);
      return result && ({ ...value, result } as ShownRound);
    }
    if (value.kind === 'cities') {
      return Array.isArray(value.round?.answers) ? (value as ShownCities) : undefined;
    }
    if (value.kind === 'journey') {
      return Array.isArray(value.round?.named) ? (value as ShownJourney) : undefined;
    }
    const { game } = value as Partial<ShownMap>;
    return Array.isArray(game?.found) ? (value as ShownMap) : undefined;
  } catch {
    return undefined;
  }
}

function write(shown: ShownResults) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...shown, version: VERSION }));
  } catch {
    // Not older results in their place.
    dropShownResults();
  }
}

type ToKeep<T extends Shown> = Omit<T, 'entries' | 'saved'> & { entry: string };

/** Keeps results as they show; shown before, what is known of them stays. */
export function keepShownResults({
  entry,
  ...results
}: ToKeep<ShownRound> | ToKeep<ShownMap> | ToKeep<ShownCities> | ToKeep<ShownJourney>) {
  shownHere = true;
  const old = read();
  const same = old?.id === results.id ? old : undefined;
  write({
    ...same,
    ...results,
    owner: results.owner ?? same?.owner,
    before:
      ('before' in results ? results.before : undefined) ??
      (same && 'before' in same ? same.before : undefined),
    entries: [...new Set([...(same?.entries ?? []), entry])],
  } as ShownResults);
}

/** Notes that the results with this id are saved, and what the server said of them. */
export function markShownSaved(
  id: string,
  saved: NonNullable<ShownRound['saved']> | NonNullable<ShownMap['saved']> | true,
) {
  const shown = read();
  if (shown?.id === id) write({ ...shown, saved } as ShownResults);
}

/**
 * The results shown on this history entry, unless `username` is logged in and they are
 * someone else's.
 */
export function shownResultsAt(entry: string, username: string | undefined) {
  if (entry === FIRST_ENTRY && !shownHere && freshVisit()) return undefined;
  const shown = read();
  return shown?.entries.includes(entry) && ownedBy(shown, username) ? shown : undefined;
}

/** A round's results shown on this entry, with these settings. */
export function shownRoundAt(entry: string, config: RoundConfig, username: string | undefined) {
  const shown = shownResultsAt(entry, username);
  return shown?.kind === 'round' && sameSettings(shown.result.config, config) ? shown : undefined;
}

/** A finished map shown on this entry, with these settings. */
export function shownMapAt(entry: string, settings: FillSettings, username: string | undefined) {
  const shown = shownResultsAt(entry, username);
  return shown?.kind === 'map' && sameFillSettings(shown.game, settings) ? shown : undefined;
}

/** A finished round of Find the city shown on this entry, with these settings. */
export function shownCitiesAt(entry: string, settings: CitySettings, username: string | undefined) {
  const shown = shownResultsAt(entry, username);
  return shown?.kind === 'cities' && sameCitySettings(shown.round, settings) ? shown : undefined;
}

/** A finished journey of Overland shown on this entry, of this length. */
export function shownJourneyAt(entry: string, length: JourneyLength, username: string | undefined) {
  const shown = shownResultsAt(entry, username);
  return shown?.kind === 'journey' && shown.round.length === length ? shown : undefined;
}

/** Forgets the results: a new round began. */
export function dropShownResults() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // No storage: nothing was kept.
  }
}

/** Forgets this player's results: a new account of the same name isn't theirs. */
export function dropShownResultsOwnedBy(username: string) {
  if (read()?.owner?.toLowerCase() === username.toLowerCase()) dropShownResults();
}
