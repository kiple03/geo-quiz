import type { FinishedVoyageRound, VoyageQuestion, VoyageRound } from '../../data/voyage';
import type { RoundState } from '../engine/round';
import { findGameMode } from '../modes/registry';
import { isAnswerRecord, ownedBy, parseRoundState } from '../pendingRound';

/**
 * The day's round of the Daily voyage, kept in this browser (ADR 0068): there is one try a day, so
 * closing the tab must not give a new one. A round for each player and one for nobody known (ADR
 * 0079): the round being played, or the finished one until the server has saved it. A logged-out
 * player's finished round stays: it shows their arrival again, and is saved if they log in the
 * same day.
 */
export interface PlayingVoyage extends VoyageRound {
  state: RoundState;
  /** Who plays it, if known: it is only for them. */
  owner?: string;
}

export interface FinishedVoyage {
  round: FinishedVoyageRound;
  owner?: string;
  /** Once a logged-out player has arrived: until when their arrival is shown, in ms. */
  shownUntil?: number;
}

type Slot = ({ kind: 'playing' } & PlayingVoyage) | ({ kind: 'finished' } & FinishedVoyage);

const KEY = 'geo-quiz.voyageRound';
const ARRIVED_KEY = 'geo-quiz.voyageArrived';
/** 2: a list, in the order they were last kept; 1 was a single round, which is still read. */
const VERSION = 2;

/** What storage didn't take (blocked or full), by `nameOf`: kept for as long as the page is open. */
const unstored = new Map<string, Slot>();

const nameOf = (owner: string | undefined) => owner?.toLowerCase() ?? '';
const ownerIs = (owner: string | undefined) => (slot: Slot) => nameOf(slot.owner) === nameOf(owner);

function writeSlot(slot: Slot): void {
  const before = readStored();
  const guests = unstored.get('');
  if (guests && isSameRound(guests, slot)) unstored.delete('');
  // Last again, if it isn't taken now either.
  unstored.delete(nameOf(slot.owner));
  // A guest's round that a login took over moves to its player.
  const isReplaced = (old: Slot) =>
    ownerIs(slot.owner)(old) || (old.owner === undefined && isSameRound(old, slot));
  const others = before.filter((old) => !isReplaced(old) && isOfUse(old));
  if (store([...others, slot])) return;
  // Again without the one from before, which must not come back instead of it: unless it is an
  // earlier moment of the same round, so that a reload doesn't start the day's round anew.
  store(others);
  if (store([...others, slot])) return;
  const earlier = before.find((old) => old.kind === 'playing' && isSameRound(old, slot));
  if (earlier) store([...others, earlier]);
  unstored.set(nameOf(slot.owner), slot);
}

const isSameRound = (a: Slot, b: Slot) => dateOf(a) === dateOf(b) && startOf(a) === startOf(b);
const startOf = (slot: Slot) =>
  slot.kind === 'playing' ? slot.state.startedAt : slot.round.startedAt;

/** Whether there is still something to do with it: finish, send, show or save it. */
function isOfUse(slot: Slot, grace = GRACE_MS): boolean {
  const until = slot.kind === 'playing' ? slot.until : (slot.shownUntil ?? Infinity) + grace;
  return Date.now() < until;
}

/** Whether storage took it. */
function store(slots: readonly Slot[]): boolean {
  try {
    if (slots.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ version: VERSION, slots }));
    return true;
  } catch {
    return false;
  }
}

const dateOf = (slot: Slot) => (slot.kind === 'playing' ? slot.date : slot.round.date);

export const keepPlayingVoyage = (playing: PlayingVoyage) =>
  writeSlot({ kind: 'playing', ...playing });

export const keepFinishedVoyage = (finished: FinishedVoyage) =>
  writeSlot({ kind: 'finished', ...finished });

/** Forgets the round of `owner`; undefined: of nobody known. */
export function clearKeptVoyage(owner: string | undefined): void {
  unstored.delete(nameOf(owner));
  const kept = readStored();
  const others = kept.filter((slot) => !ownerIs(owner)(slot));
  if (others.length < kept.length) store(others);
}

/** So long after midnight the server still saves a round started before it (`VoyageService.GRACE`). */
const GRACE_MS = 3_600_000;

/**
 * The round for `username` (undefined: nobody is logged in): their own, else the last one kept that
 * they may have, a guest's or that of a player whose login ended.
 */
function slotFor(username: string | undefined): Slot | undefined {
  const grace = username === undefined ? 0 : GRACE_MS;
  const theirs = readSlots().filter((slot) => ownedBy(slot, username) && isOfUse(slot, grace));
  return (username && theirs.find(ownerIs(username))) || theirs.at(-1);
}

/** The round `username` (undefined: not logged in) left, while it can still be finished. */
export function playingVoyage(username: string | undefined): PlayingVoyage | undefined {
  const slot = slotFor(username);
  return slot?.kind === 'playing' ? slot : undefined;
}

/** The finished round, while there is something to do with it: to show it, or to save it. */
export function finishedVoyage(username: string | undefined): FinishedVoyage | undefined {
  const slot = slotFor(username);
  return slot?.kind === 'finished' ? slot : undefined;
}

/** A new account never gets the round of a deleted one with its name (ADR 0016). */
export const dropKeptVoyageOwnedBy = (username: string) => clearKeptVoyage(username);

/** The player just finished the round of `date`: the way there is still to be seen. */
export function markArriving(date: string): void {
  try {
    sessionStorage.setItem(ARRIVED_KEY, date);
  } catch {
    // No storage: the voyage shows them there already.
  }
}

/** Whether the way to `date`'s country is still to be seen. */
export function isArriving(date: string): boolean {
  try {
    return sessionStorage.getItem(ARRIVED_KEY) === date;
  } catch {
    return false;
  }
}

/** The player sees the way there now: it shows once. */
export function clearArriving(): void {
  try {
    sessionStorage.removeItem(ARRIVED_KEY);
  } catch {
    // No storage: nothing was noted.
  }
}

/** Whether this is still what is kept: an answer from the server may come after a newer one. */
export function isStillKept({ round, owner }: FinishedVoyage): boolean {
  const slot = readSlots().find(ownerIs(owner));
  return slot?.kind === 'finished' && isSameRound(slot, { kind: 'finished', round });
}

/** What storage didn't take is newer than what it has of the same round. */
function readSlots(): Slot[] {
  const stored = readStored().filter((slot) => !unstored.has(nameOf(slot.owner)));
  return [...stored, ...unstored.values()];
}

function readStored(): Slot[] {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as {
      version?: number;
      slots?: unknown;
    } | null;
    if (stored?.version === 1) return [stored].map(parseSlot).filter((slot) => slot !== undefined);
    if (stored?.version !== VERSION || !Array.isArray(stored.slots)) return [];
    return stored.slots.map(parseSlot).filter((slot) => slot !== undefined);
  } catch {
    return [];
  }
}

/** Anything the round couldn't have written counts as nothing. */
function parseSlot(value: unknown): Slot | undefined {
  const slot = value as (Partial<PlayingVoyage & FinishedVoyage> & Record<string, unknown>) | null;
  if (typeof slot !== 'object' || slot === null) return undefined;
  const owner = typeof slot.owner === 'string' ? { owner: slot.owner } : {};
  if (slot.kind === 'playing') {
    const state = parseRoundState(slot.state);
    const { date, until, questions } = slot;
    if (
      !state ||
      typeof date !== 'string' ||
      typeof until !== 'number' ||
      !Array.isArray(questions) ||
      questions.length !== state.questions.length ||
      !questions.every(isPlayable)
    ) {
      return undefined;
    }
    return { kind: 'playing', date, until, questions, state, ...owner };
  }
  const { round, shownUntil } = slot;
  if (
    slot.kind !== 'finished' ||
    typeof round?.date !== 'string' ||
    typeof round.startedAt !== 'number' ||
    typeof round.finishedAt !== 'number' ||
    !Array.isArray(round.answers) ||
    !round.answers.every(isAnswerRecord)
  ) {
    return undefined;
  }
  const shown = typeof shownUntil === 'number' ? { shownUntil } : {};
  return { kind: 'finished', round, ...owner, ...shown };
}

/** Whether this version of the game has the question's game and method. */
const isPlayable = ({ modeId, method }: VoyageQuestion) =>
  findGameMode(modeId)?.answerMethods.includes(method) === true;
