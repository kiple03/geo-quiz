import {
  isAnswerMethod,
  type AnswerRecord,
  type RoundConfig,
  type RoundResult,
} from './engine/types';
import { roundSearchFor } from './settings';

/**
 * A finished round that a logged-out player may still save (ADR 0012): kept in this
 * tab's `sessionStorage` while they log in or register from its results screen, so the
 * game can show the same results again and save the round under its own id.
 *
 * One slot: a newer round replaces an older one, and starting a new round drops it. Storage that is missing, full or
 * holds something else never breaks the game; the round is then simply not kept.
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

const KEY = 'geo-quiz.pendingRound';
/**
 * 2: the config has an answer method (ADR 0022); 3: and the territories setting (ADR
 * 0027). A round kept before is dropped.
 */
const VERSION = 3;

/** Keeps a finished round, replacing the one kept before. */
export function keepPendingRound(roundId: string, result: RoundResult, owner?: string): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ version: VERSION, roundId, result, owner }));
  } catch {
    // No storage (disabled, full): the round can't be kept, the game goes on.
  }
}

/**
 * The kept round for `username` to save, if it was played with these settings (same
 * mode, answer method, regions and territories: other settings mean the player moved on), and by
 * them if its player is known. Usernames match regardless of case, like logging in.
 */
export function pendingRoundFor(config: RoundConfig, username: string): PendingRound | undefined {
  const pending = readPendingRound();
  if (!pending) return undefined;
  const kept = pending.result.config;
  if (
    kept.modeId !== config.modeId ||
    kept.answerMethod !== config.answerMethod ||
    roundSearchFor(kept) !== roundSearchFor(config)
  ) {
    return undefined;
  }
  if (pending.owner !== undefined && pending.owner.toLowerCase() !== username.toLowerCase()) {
    return undefined;
  }
  return pending;
}

/**
 * Forgets the kept round: only the one with `roundId` if given, so finishing with an
 * older round (e.g. a slow save) never drops a newer one; otherwise whatever is kept.
 */
export function clearPendingRound(roundId?: string): void {
  try {
    if (roundId !== undefined && readPendingRound()?.roundId !== roundId) return;
    sessionStorage.removeItem(KEY);
  } catch {
    // No storage: nothing was kept.
  }
}

/**
 * Forgets a round kept for this player (its `owner`), when a new account takes that name:
 * a deleted account's name can be registered again (ADR 0016), and the new account never
 * gets the old one's round. A round with no known player (played logged out) is kept.
 */
export function dropPendingRoundOwnedBy(username: string): void {
  const pending = readPendingRound();
  if (pending?.owner?.toLowerCase() === username.toLowerCase()) clearPendingRound();
}

/** The kept round; anything unreadable is removed and counts as none. */
function readPendingRound(): PendingRound | undefined {
  let stored: string | null;
  try {
    stored = sessionStorage.getItem(KEY);
  } catch {
    return undefined;
  }
  if (stored === null) return undefined;
  const pending = parsePendingRound(stored);
  if (!pending) {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // Reading worked a moment ago; if removing doesn't, it is still ignored.
    }
  }
  return pending;
}

function parsePendingRound(stored: string): PendingRound | undefined {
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
  const result = parseRoundResult(value.result);
  if (!result) return undefined;
  const pending: PendingRound = { roundId: value.roundId, result };
  if (typeof value.owner === 'string') pending.owner = value.owner;
  return pending;
}

function parseRoundResult(value: unknown): RoundResult | undefined {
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

function isAnswerRecord(value: unknown): value is AnswerRecord {
  if (!isObject(value) || !isObject(value.question)) return false;
  const { targetId, options } = value.question;
  return (
    typeof targetId === 'string' &&
    (options === undefined || isStringArray(options)) &&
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
