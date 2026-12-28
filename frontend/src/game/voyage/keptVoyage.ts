import type { FinishedVoyageRound, VoyageQuestion, VoyageRound } from '../../data/voyage';
import type { RoundState } from '../engine/round';
import { findGameMode } from '../modes/registry';
import { isAnswerRecord, notSomeoneElses, parseRoundState } from '../pendingRound';

/**
 * The day's round of the Daily voyage, kept in this browser (ADR 0068): there is one try a day, so
 * closing the tab must not give a new one. One slot, which holds the round being played, or the
 * finished one until the server has saved it. A logged-out player's finished round stays: it
 * shows their arrival again, and is saved if they log in the same day. Log out doesn't hide it, as
 * it does other rounds (ADR 0079): that would give a second try.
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
const VERSION = 1;

/** What storage didn't take (blocked or full): kept for as long as the page is open. */
let unstored: Slot | undefined;

function writeSlot(slot: Slot): void {
  const text = JSON.stringify({ version: VERSION, ...slot });
  if (store(text)) {
    unstored = undefined;
    return;
  }
  // Again without the one from before, which must not come back instead of it: unless it is an
  // earlier moment of the same round, so that a reload doesn't start the day's round anew.
  const before = readStored();
  clearKeptVoyage();
  if (store(text)) return;
  if (before?.kind === 'playing' && before.date === dateOf(slot)) {
    store(JSON.stringify({ version: VERSION, ...before }));
  }
  unstored = slot;
}

/** Whether storage took it. */
function store(text: string): boolean {
  try {
    localStorage.setItem(KEY, text);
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

export function clearKeptVoyage(): void {
  unstored = undefined;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // No storage: nothing was kept.
  }
}

/** The round `username` (undefined: not logged in) left, while it can still be finished. */
export function playingVoyage(username: string | undefined): PlayingVoyage | undefined {
  const slot = readSlot();
  return slot?.kind === 'playing' && notSomeoneElses(slot, username) && Date.now() < slot.until
    ? slot
    : undefined;
}

/** So long after midnight the server still saves a round started before it (`VoyageService.GRACE`). */
const GRACE_MS = 3_600_000;

/** The finished round, while there is something to do with it: to show it, or to save it. */
export function finishedVoyage(username: string | undefined): FinishedVoyage | undefined {
  const slot = readSlot();
  const grace = username === undefined ? 0 : GRACE_MS;
  return slot?.kind === 'finished' &&
    notSomeoneElses(slot, username) &&
    Date.now() < (slot.shownUntil ?? Infinity) + grace
    ? slot
    : undefined;
}

/** A new account never gets the round of a deleted one with its name (ADR 0016). */
export function dropKeptVoyageOwnedBy(username: string): void {
  if (readSlot()?.owner?.toLowerCase() === username.toLowerCase()) clearKeptVoyage();
}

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
  const slot = readSlot();
  return (
    slot?.kind === 'finished' &&
    slot.owner === owner &&
    slot.round.date === round.date &&
    slot.round.startedAt === round.startedAt
  );
}

const readSlot = () => unstored ?? readStored();

function readStored(): Slot | undefined {
  try {
    const stored = localStorage.getItem(KEY);
    return stored === null ? undefined : parseSlot(JSON.parse(stored));
  } catch {
    return undefined;
  }
}

/** Anything the round couldn't have written counts as nothing. */
function parseSlot(value: unknown): Slot | undefined {
  const slot = value as (Partial<PlayingVoyage & FinishedVoyage> & Record<string, unknown>) | null;
  if (typeof slot !== 'object' || slot?.version !== VERSION) return undefined;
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
