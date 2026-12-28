import { ownedBy } from './pendingRound';

/**
 * A round kept in the tab (ADR 0029) by a game with rounds of its own (ADRs 0078, 0080): the one
 * being played, or a finished one that a logged-out player may still save once logged in.
 */
export interface Kept<Round> {
  /** The round's own id, as its results have: only it may drop or replace what is kept of it. */
  id: string;
  round: Round;
  /** Who plays it, if known: it comes back only for them. */
  owner?: string;
  /** For the strip, which shows what was left last (ADR 0052). */
  keptAt: number;
}

interface SlotOptions<Round> {
  /** Its key in `sessionStorage`. */
  key: string;
  /** Up when what is kept no longer reads the same. */
  version: number;
  /** Whether what was read is a round at all. */
  reads: (round: Partial<Round> | undefined) => boolean;
  /** Whether there is something to go on with; one not begun isn't kept. */
  isBegun: (round: Round) => boolean;
  isOver: (round: Round) => boolean;
}

export type KeptSlot<Round> = ReturnType<typeof keptSlot<Round>>;

/**
 * A game's slot in the tab, of its own like Fill the map's (`fill/keptGame`), so that games
 * waiting don't push each other out. Storage that is missing or full never breaks the game.
 */
export function keptSlot<Round>({ key, version, reads, isBegun, isOver }: SlotOptions<Round>) {
  function read(): Kept<Round> | undefined {
    try {
      const kept = JSON.parse(sessionStorage.getItem(key) ?? 'null') as
        (Partial<Kept<Round>> & { version?: number }) | null;
      if (kept?.version !== version || !reads(kept.round)) return undefined;
      return kept as Kept<Round>;
    } catch {
      return undefined;
    }
  }

  function drop(): void {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // No storage: nothing was kept.
    }
  }

  return {
    drop,

    /** Keeps the round, in place of the one before. */
    keep(round: Round, owner: string | undefined, id: string): void {
      if (!isBegun(round)) return;
      try {
        const kept: Kept<Round> = { id, round, owner, keptAt: Date.now() };
        sessionStorage.setItem(key, JSON.stringify({ version, ...kept }));
      } catch {
        drop();
      }
    },

    /** The round waiting to be gone on with, for this player (undefined: not known). */
    waiting(player: string | undefined): Kept<Round> | undefined {
      const kept = read();
      return kept && !isOver(kept.round) && ownedBy(kept, player) ? kept : undefined;
    },

    /** A finished round to save after a login. */
    finished(player: string): Kept<Round> | undefined {
      const kept = read();
      return kept && isOver(kept.round) && ownedBy(kept, player) ? kept : undefined;
    },

    /** Drops this round if it is still the one kept: the player may have begun another. */
    dropOf(id: string): void {
      if (read()?.id === id) drop();
    },

    /** Whether the player has begun another round since this one. */
    hasBegunAnother(id: string): boolean {
      const kept = read();
      return kept !== undefined && kept.id !== id && !isOver(kept.round);
    },

    /** A new account never gets the round of a deleted one with its name (ADR 0016). */
    dropOwnedBy(username: string): void {
      if (read()?.owner?.toLowerCase() === username.toLowerCase()) drop();
    },
  };
}
