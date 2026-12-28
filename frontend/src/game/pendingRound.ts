import { hasLoggedOut } from '../auth/loggedOut';
import type { RoundState } from './engine/round';
import {
  isAnswerMethod,
  type AnswerRecord,
  type Question,
  type RoundConfig,
  type RoundResult,
} from './engine/types';
import { roundSearchFor } from './settings';

/**
 * The tab's current round, kept in `sessionStorage` (ADRs 0012, 0029). One slot, which
 * holds either:
 *
 * - a round being played (`PlayingRound`, issue #77): written after every answer and
 *   "Next", so a player who leaves it (another page, Back, a reload) can come back to the
 *   same question; or
 * - a finished round that a logged-out player may still save (`PendingRound`): kept
 *   while they log in or register from its results screen, so the game can show the
 *   same results again and save the round under its own id.
 *
 * A newer round replaces an older one, and starting a new round drops it. Storage that
 * is missing, full or holds something else never breaks the game; the round is then
 * simply not kept.
 */
export interface PendingRound {
  roundId: string;
  result: RoundResult;
  /**
   * Who played it, if known: a round whose save got a 401 (the session ended) is only
   * given back to that player, never to whoever logs in next in this tab.
   */
  owner?: string;
}

/** A round being played, as the engine holds it (ADR 0029). */
export interface PlayingRound {
  roundId: string;
  /** Asking or showing an answer; never finished. */
  state: RoundState;
  /** Who is playing it, if known: it comes back only for them (like `PendingRound`). */
  owner?: string;
  /**
   * When the player left while a question was asked: on return its clock goes on from
   * there (`resumeRound`). Unset while the round is on screen.
   */
  leftAt?: number;
  /** When it was last kept: with a map waiting too, the later one was left last (ADR 0052). */
  keptAt?: number;
}

const KEY = 'geo-quiz.pendingRound';
/**
 * 2: the config has an answer method (ADR 0022); 3: and the territories setting (ADR
 * 0027); 4: the slot also holds a round being played (`kind`, ADR 0029). A round kept
 * before is dropped.
 */
const VERSION = 4;

type Slot = ({ kind: 'finished' } & PendingRound) | ({ kind: 'playing' } & PlayingRound);

function writeSlot(slot: Slot): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ version: VERSION, ...slot }));
  } catch {
    // No storage (disabled, full): the round can't be kept, the game goes on. Nor may
    // an older one stay in its place, e.g. a finished round a login would bring back.
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // No storage at all: nothing was kept.
    }
  }
}

/** Keeps a finished round, replacing the one kept before. */
export function keepPendingRound(roundId: string, result: RoundResult, owner?: string): void {
  writeSlot({ kind: 'finished', roundId, result, owner });
}

/**
 * Keeps the round being played, replacing whatever was kept: called after every change,
 * while it is on screen (so without `leftAt`). A finished round is not kept here.
 */
export function keepPlayingRound(roundId: string, state: RoundState, owner?: string): void {
  if (state.phase === 'finished') return;
  writeSlot({ kind: 'playing', roundId, state, owner, keptAt: Date.now() });
}

/**
 * Notes that the player left the round with `roundId` at `at`, while a question was
 * asked. Nothing if the slot holds another round by now.
 */
export function markRoundLeft(roundId: string, at: number): void {
  const slot = readSlot();
  if (slot?.kind !== 'playing' || slot.roundId !== roundId) return;
  writeSlot({ ...slot, leftAt: at, keptAt: at });
}

/**
 * The round being played for these settings (same mode, answer method, regions and
 * territories), unless `username` is logged in and someone else played it.
 */
export function playingRoundFor(
  config: RoundConfig,
  username: string | undefined,
): PlayingRound | undefined {
  const playing = waitingRound(username);
  return playing && sameSettings(playing.state.config, config) ? playing : undefined;
}

/**
 * The round waiting to be gone on with, whatever its settings (the start screens and
 * the home page show it), unless `username` is logged in and someone else played it.
 */
export function waitingRound(username: string | undefined): PlayingRound | undefined {
  const slot = readSlot();
  if (slot?.kind !== 'playing' || !ownedBy(slot, username)) return undefined;
  return withoutKind(slot);
}

/** Forgets the round being played with `roundId`; a finished round kept by now stays. */
export function clearPlayingRound(roundId: string): void {
  const slot = readSlot();
  if (slot?.kind === 'playing' && slot.roundId === roundId) clearPendingRound(roundId);
}

/** A slot's round, without what tells the two kinds apart in storage. */
function withoutKind<T extends { kind: string }>(slot: T): Omit<T, 'kind'> {
  const round: Partial<T> = { ...slot };
  delete round.kind;
  return round as Omit<T, 'kind'>;
}

/** The settings that pick a round's board, as on a start screen. */
export type RoundSettings = Pick<
  RoundConfig,
  'modeId' | 'answerMethod' | 'regions' | 'territories'
>;

/** Whether two rounds have the same mode, answer method, regions and territories. */
export const sameSettings = (kept: RoundSettings, config: RoundSettings) =>
  kept.modeId === config.modeId &&
  kept.answerMethod === config.answerMethod &&
  roundSearchFor(kept) === roundSearchFor(config);

/**
 * Whether `username` (undefined: nobody is logged in, or it isn't known) may have what the tab
 * keeps: their own, one of nobody known, or anyone's while nobody is logged in (a login that
 * ended, a server that can't be reached), unless its player pressed Log out (ADR 0079).
 */
export const ownedBy = (slot: { owner?: string }, username: string | undefined) =>
  notSomeoneElses(slot, username) &&
  (username !== undefined || slot.owner === undefined || !hasLoggedOut(slot.owner));

/** The same, also after Log out. Usernames match regardless of case. */
export const notSomeoneElses = (slot: { owner?: string }, username: string | undefined) =>
  slot.owner === undefined ||
  username === undefined ||
  slot.owner.toLowerCase() === username.toLowerCase();

/**
 * The kept round for `username` to save, if it was played with these settings (same
 * mode, answer method, regions and territories: other settings mean the player moved on), and by
 * them if its player is known. Usernames match regardless of case, like logging in.
 */
export function pendingRoundFor(config: RoundConfig, username: string): PendingRound | undefined {
  const slot = readSlot();
  if (slot?.kind !== 'finished') return undefined;
  if (!sameSettings(slot.result.config, config) || !ownedBy(slot, username)) return undefined;
  return withoutKind(slot);
}

/** Whether the player has begun another round since this one: an answer to a save may be late. */
export function hasBegunAnother(roundId: string): boolean {
  const slot = readSlot();
  return slot?.kind === 'playing' && slot.roundId !== roundId;
}

/**
 * Forgets the kept round: only the one with `roundId` if given, so finishing with an
 * older round (e.g. a slow save) never drops a newer one; otherwise whatever is kept.
 */
export function clearPendingRound(roundId?: string): void {
  try {
    if (roundId !== undefined && readSlot()?.roundId !== roundId) return;
    sessionStorage.removeItem(KEY);
  } catch {
    // No storage: nothing was kept.
  }
}

/**
 * Forgets a round kept for this player (its `owner`), finished or not, when a new account
 * takes that name: a deleted account's name can be registered again (ADR 0016), and the
 * new account never gets the old one's round. A round with no known player (played
 * logged out) is kept.
 */
export function dropPendingRoundOwnedBy(username: string): void {
  const slot = readSlot();
  if (slot?.owner?.toLowerCase() === username.toLowerCase()) clearPendingRound();
}

/** The kept round; anything unreadable is removed and counts as none. */
function readSlot(): Slot | undefined {
  let stored: string | null;
  try {
    stored = sessionStorage.getItem(KEY);
  } catch {
    return undefined;
  }
  if (stored === null) return undefined;
  const slot = parseSlot(stored);
  if (!slot) {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // Reading worked a moment ago; if removing doesn't, it is still ignored.
    }
  }
  return slot;
}

function parseSlot(stored: string): Slot | undefined {
  let value: unknown;
  try {
    value = JSON.parse(stored);
  } catch {
    return undefined;
  }
  if (
    !isObject(value) ||
    value.version !== VERSION ||
    typeof value.roundId !== 'string' ||
    (value.owner !== undefined && typeof value.owner !== 'string')
  ) {
    return undefined;
  }
  const owner = typeof value.owner === 'string' ? { owner: value.owner } : {};
  if (value.kind === 'finished') {
    const result = parseRoundResult(value.result);
    return result && { kind: 'finished', roundId: value.roundId, result, ...owner };
  }
  if (value.kind === 'playing') {
    const state = parseRoundState(value.state);
    if (!state || (value.leftAt !== undefined && !isNumber(value.leftAt))) return undefined;
    const leftAt = isNumber(value.leftAt) ? { leftAt: value.leftAt } : {};
    const keptAt = isNumber(value.keptAt) ? { keptAt: value.keptAt } : {};
    return { kind: 'playing', roundId: value.roundId, state, ...owner, ...leftAt, ...keptAt };
  }
  return undefined;
}

/** A round being played, checked to be one the engine could have made. */
export function parseRoundState(value: unknown): RoundState | undefined {
  if (!isObject(value)) return undefined;
  const { config, questions, current, answers, phase, startedAt, askedAt, finishedAt } = value;
  if (
    !isRoundConfig(config) ||
    !Array.isArray(questions) ||
    questions.length === 0 ||
    !questions.every(isQuestion) ||
    !Array.isArray(answers) ||
    !answers.every(isAnswerRecord) ||
    (phase !== 'asking' && phase !== 'feedback') ||
    !Number.isInteger(current) ||
    ![startedAt, askedAt].every(isNumber) ||
    finishedAt !== null
  ) {
    return undefined;
  }
  const at = current as number;
  const answered = phase === 'feedback' ? at + 1 : at;
  if (at < 0 || at >= questions.length || answers.length !== answered) return undefined;
  return {
    config,
    questions,
    current: at,
    answers,
    phase,
    startedAt: startedAt as number,
    askedAt: askedAt as number,
    finishedAt: null,
  };
}

export function parseRoundResult(value: unknown): RoundResult | undefined {
  if (!isObject(value)) return undefined;
  const { config, answers, score, total, startedAt, finishedAt, durationMs } = value;
  if (
    !isRoundConfig(config) ||
    !Array.isArray(answers) ||
    !answers.every(isAnswerRecord) ||
    ![score, total, startedAt, finishedAt, durationMs].every(isNumber)
  ) {
    return undefined;
  }
  return {
    config,
    answers,
    score: score as number,
    total: total as number,
    startedAt: startedAt as number,
    finishedAt: finishedAt as number,
    durationMs: durationMs as number,
  };
}

function isRoundConfig(value: unknown): value is RoundConfig {
  return (
    isObject(value) &&
    typeof value.modeId === 'string' &&
    isAnswerMethod(value.answerMethod) &&
    isNumber(value.questionCount) &&
    (value.autoAdvanceMs === null || isNumber(value.autoAdvanceMs)) &&
    isStringArray(value.regions) &&
    typeof value.territories === 'boolean'
  );
}

function isQuestion(value: unknown): value is Question {
  return (
    isObject(value) &&
    typeof value.targetId === 'string' &&
    (value.options === undefined || isStringArray(value.options))
  );
}

export function isAnswerRecord(value: unknown): value is AnswerRecord {
  if (!isObject(value)) return false;
  return (
    isQuestion(value.question) &&
    typeof value.answer === 'string' &&
    (value.typed === undefined || typeof value.typed === 'string') &&
    typeof value.correct === 'boolean' &&
    isNumber(value.askedAt) &&
    isNumber(value.answeredAt)
  );
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');
