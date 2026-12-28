import { ownedBy } from '../pendingRound';
import type { LetterGame } from './letterGame';

/**
 * A to Z kept in the browser (ADR 0077). The letters, in `localStorage`: every country found is
 * noted at once, so a closed tab loses nothing, and stays until the server has it; a logged-out
 * player's stay until someone logs in. And the letter being played, in the tab, only so that a
 * reload (a phone does that by itself) goes on with it.
 */

/** The most found in one go, by letter. */
export type Counts = Readonly<Record<string, number>>;

const KEY = 'geo-quiz.letters';
const GAME_KEY = 'geo-quiz.letterGame';
const VERSION = 1;

/** By player, in lower case (usernames match regardless of it); '' for nobody logged in. */
type Kept = Record<string, Counts>;

/** What storage didn't take (blocked or full): kept for as long as the page is open. */
let unstored: Kept | undefined;

const nameOf = (player: string | undefined) => player?.toLowerCase() ?? '';

function read(): Kept {
  if (unstored) return unstored;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null') as {
      version?: number;
      players?: Record<string, Record<string, unknown>>;
    } | null;
    if (parsed?.version !== VERSION || typeof parsed.players !== 'object') return {};
    return Object.fromEntries(
      Object.entries(parsed.players).map(([player, counts]) => [
        player,
        Object.fromEntries(
          Object.entries(counts).filter(
            (entry): entry is [string, number] =>
              /^[A-Z]$/.test(entry[0]) && Number.isInteger(entry[1]) && (entry[1] as number) > 0,
          ),
        ),
      ]),
    );
  } catch {
    return {};
  }
}

function write(kept: Kept): void {
  const players = Object.fromEntries(
    Object.entries(kept).filter(([, counts]) => Object.keys(counts).length > 0),
  );
  try {
    if (Object.keys(players).length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ version: VERSION, players }));
    unstored = undefined;
  } catch {
    unstored = players;
  }
}

/** The better of each letter. */
export function mostOf(a: Counts, b: Counts): Counts {
  const most: Record<string, number> = { ...a };
  for (const [letter, found] of Object.entries(b)) {
    most[letter] = Math.max(found, most[letter] ?? 0);
  }
  return most;
}

/** What isn't on the server yet: the player's own, and what was found while logged out. */
export function keptLetters(player: string | undefined): Counts {
  const kept = read();
  return mostOf(kept[''] ?? {}, kept[nameOf(player)] ?? {});
}

export function keepLetter(letter: string, found: number, player: string | undefined): void {
  if (found === 0) return;
  const kept = read();
  const name = nameOf(player);
  write({ ...kept, [name]: mostOf(kept[name] ?? {}, { [letter]: found }) });
}

/** The server has these: what was found since then stays. */
export function dropSentLetters(sent: Counts, player: string | undefined): void {
  const kept = read();
  const left = (counts: Counts = {}) =>
    Object.fromEntries(Object.entries(counts).filter(([l, found]) => found > (sent[l] ?? 0)));
  const name = nameOf(player);
  write({ ...kept, '': left(kept['']), [name]: left(kept[name]) });
}

/** A new account never gets the letters of a deleted one with its name (ADR 0016). */
export function dropKeptLettersOwnedBy(username: string): void {
  try {
    if (nameOf(readGame()?.owner) === nameOf(username)) endLetterGame();
  } catch {
    // Nothing that can be read was kept.
  }
  const kept = read();
  if (!(nameOf(username) in kept)) return;
  write({ ...kept, [nameOf(username)]: {} });
}

/** Keeps the letter being played for a reload. */
export function keepLetterGame({ letter, found }: LetterGame, owner: string | undefined): void {
  try {
    sessionStorage.setItem(GAME_KEY, JSON.stringify({ version: VERSION, letter, found, owner }));
  } catch {
    // No storage: a reload starts the letter again.
  }
}

interface KeptGame {
  version?: number;
  letter?: string;
  found?: unknown;
  owner?: string;
}
const readGame = () => JSON.parse(sessionStorage.getItem(GAME_KEY) ?? 'null') as KeptGame | null;

/** What was found of `letter` before a reload, for this player. */
export function keptLetterGame(letter: string, player: string | undefined): string[] {
  try {
    const kept = readGame();
    if (kept?.version !== VERSION || kept.letter !== letter || !Array.isArray(kept.found))
      return [];
    return ownedBy(kept, player) ? kept.found.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** Who played `letter` before a reload, if known; not a player who pressed Log out (ADR 0079). */
export function keptLetterOwner(letter: string | undefined): string | undefined {
  try {
    const kept = readGame();
    if (kept?.version !== VERSION || kept.letter !== letter) return undefined;
    return ownedBy(kept, undefined) ? kept.owner : undefined;
  } catch {
    return undefined;
  }
}

/** The letter isn't being played any more. */
export function endLetterGame(): void {
  try {
    sessionStorage.removeItem(GAME_KEY);
  } catch {
    // No storage: nothing was kept.
  }
}
