import { ownedBy } from '../pendingRound';
import { sameCitySettings, type CitySettings } from './cityGames';
import { isBegun, isOver, type CityRound } from './cityRound';

/**
 * A round of Find the city kept in the tab (ADR 0078), in a slot of its own like Fill the map's
 * (`fill/keptGame`): the one being played, or a finished one that a logged-out player may still
 * save once logged in. Storage that is missing or full never breaks the game.
 */
export interface KeptCities {
  /** The round's own id, as its results have: only it may drop or replace what is kept of it. */
  id: string;
  round: CityRound;
  /** Who plays it, if known: it comes back only for them. */
  owner?: string;
  /** For the strip, which shows what was left last (ADR 0052). */
  keptAt: number;
}

const KEY = 'geo-quiz.cityRound';
const VERSION = 3;

function read(): KeptCities | undefined {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as
      (Partial<KeptCities> & { version?: number }) | null;
    if (kept?.version !== VERSION || !Array.isArray(kept.round?.answers)) return undefined;
    return kept as KeptCities;
  } catch {
    return undefined;
  }
}

/** Keeps the round, in place of the one before; one not begun isn't worth going on with. */
export function keepCities(round: CityRound, owner: string | undefined, id: string): void {
  if (!isBegun(round)) return;
  try {
    const kept: KeptCities = { id, round, owner, keptAt: Date.now() };
    sessionStorage.setItem(KEY, JSON.stringify({ version: VERSION, ...kept }));
  } catch {
    dropKeptCities();
  }
}

/** The round waiting to be gone on with, with any settings, for this player (undefined: not known). */
export function waitingCities(player: string | undefined): KeptCities | undefined {
  const kept = read();
  return kept && !isOver(kept.round) && ownedBy(kept, player) ? kept : undefined;
}

/** A finished round to save after a login, with these settings. */
export function finishedCities(settings: CitySettings, player: string): KeptCities | undefined {
  const kept = read();
  return kept &&
    isOver(kept.round) &&
    sameCitySettings(kept.round, settings) &&
    ownedBy(kept, player)
    ? kept
    : undefined;
}

/** Drops this round if it is still the one kept: the player may have begun another. */
export function dropKeptCitiesOf(id: string): void {
  if (read()?.id === id) dropKeptCities();
}

/** Whether the player has begun another round since this one. */
export function hasBegunAnother(id: string): boolean {
  const kept = read();
  return kept !== undefined && kept.id !== id && !isOver(kept.round);
}

export function dropKeptCities(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // No storage: nothing was kept.
  }
}

/** A new account never gets the round of a deleted one with its name (ADR 0016). */
export function dropKeptCitiesOwnedBy(username: string): void {
  if (read()?.owner?.toLowerCase() === username.toLowerCase()) dropKeptCities();
}
