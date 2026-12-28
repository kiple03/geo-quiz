import { ownedBy } from '../pendingRound';
import { sameSettings } from './fillSettings';
import type { FillGame, FillSettings } from './fillGame';

/**
 * Fill the map kept in the tab (ADR 0047): its own slot in `sessionStorage`, next to the
 * rounds' (ADR 0029), so a map waiting and a round waiting don't push each other out. It holds
 * the game being played, always with its clock stopped where it was when written, or a
 * finished game a logged-out player may still save once logged in. Storage that is missing
 * or full never breaks the game: it is then simply not kept.
 */
export type KeptFill =
  /** `keptAt`: when it was last kept, for the strip (ADR 0052). */
  | { kind: 'playing'; game: FillGame; owner?: string; keptAt?: number }
  | { kind: 'finished'; game: FillGame; resultId: string; owner?: string };

const KEY = 'geo-quiz.fillGame';
const VERSION = 1;

function read(): KeptFill | undefined {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { version?: number } & Partial<KeptFill>;
    if (parsed.version !== VERSION || !parsed.game || !Array.isArray(parsed.game.found)) {
      return undefined;
    }
    return parsed as KeptFill;
  } catch {
    return undefined;
  }
}

function write(kept: KeptFill): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ version: VERSION, ...kept }));
  } catch {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // No storage at all: nothing was kept.
    }
  }
}

/** Keeps the game being played; its clock must be stopped (`pauseClock`). */
export function keepPlayingFill(game: FillGame, owner?: string): void {
  write({ kind: 'playing', game, owner, keptAt: Date.now() });
}

/** Keeps a finished game a logged-out player may save after logging in. */
export function keepFinishedFill(game: FillGame, resultId: string, owner?: string): void {
  write({ kind: 'finished', game, resultId, owner });
}

/** The game left with these settings, for this player (undefined: not known). */
export function playingFillFor(settings: FillSettings, player: string | undefined) {
  const kept = read();
  if (kept?.kind !== 'playing' || !sameSettings(kept.game, settings)) return undefined;
  if (!ownedBy(kept, player)) return undefined;
  return kept;
}

/** Who the game left with these settings belongs to, if anyone: it waits for the session. */
export function playingFillOwner(settings: FillSettings): string | undefined {
  const kept = read();
  return kept?.kind === 'playing' && sameSettings(kept.game, settings) ? kept.owner : undefined;
}

/** The game left with any settings, for the home tile and the start screen. */
export function waitingFill(player: string | undefined): FillGame | undefined {
  const kept = read();
  if (kept?.kind !== 'playing') return undefined;
  if (!ownedBy(kept, player)) return undefined;
  return kept.game;
}

/** When the game being played was last kept: 0 if there is none. */
export function fillKeptAt(): number {
  const kept = read();
  return kept?.kind === 'playing' ? (kept.keptAt ?? 0) : 0;
}

/** A finished game kept for saving after a login, with these settings. */
export function finishedFillFor(settings: FillSettings, player: string) {
  const kept = read();
  if (kept?.kind !== 'finished' || !sameSettings(kept.game, settings)) return undefined;
  if (!ownedBy(kept, player)) return undefined;
  return kept;
}

/** Drops a finished game kept for saving: a new game was asked for. */
export function dropFinishedFill(): void {
  if (read()?.kind === 'finished') dropKeptFill();
}

/** Drops this finished game if it is still the one kept: the player may have begun another. */
export function dropFinishedFillOf(resultId: string): void {
  const kept = read();
  if (kept?.kind === 'finished' && kept.resultId === resultId) dropKeptFill();
}

/** Whether a game is being played, so one that ended before it isn't kept in its place. */
export const isPlayingFill = () => read()?.kind === 'playing';

/** Drops a game kept for this player: a new account of the same name isn't theirs. */
export function dropKeptFillOwnedBy(username: string): void {
  if (read()?.owner?.toLowerCase() === username.toLowerCase()) dropKeptFill();
}

export function dropKeptFill(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // No storage: nothing was kept.
  }
}
