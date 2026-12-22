import { pickRandom, type Rng } from './random';
import type { AnswerRecord, Question, RoundConfig, RoundResult } from './types';

/**
 * The round engine, shared by every game mode (ADR 0003). Pure functions: no React, and
 * the caller passes in the time and the random source. The mode decides whether an
 * answer is correct; the engine only records it.
 *
 * Flow: `asking` → answer → `feedback` → next → `asking` ... → `finished`.
 * The last answer is shown as feedback too, before the round finishes. Only `asking`
 * counts towards the round's time (`answeringTime`, ADR 0026).
 */
export type RoundPhase = 'asking' | 'feedback' | 'finished';

export interface RoundState {
  config: RoundConfig;
  questions: readonly Question[];
  /** Index into `questions` of the question being asked or shown. */
  current: number;
  answers: readonly AnswerRecord[];
  phase: RoundPhase;
  startedAt: number;
  /** When the current question was shown: its time runs from here (ADR 0026). */
  askedAt: number;
  finishedAt: number | null;
}

/** Starts a round with the given questions, in order. */
export function startRound(
  config: RoundConfig,
  questions: readonly Question[],
  now: number,
): RoundState {
  if (questions.length === 0) throw new RangeError('A round needs at least one question');
  return {
    config,
    questions,
    current: 0,
    answers: [],
    phase: 'asking',
    startedAt: now,
    askedAt: now,
    finishedAt: null,
  };
}

/** The question being asked or shown; undefined once the round is finished. */
export function currentQuestion(state: RoundState): Question | undefined {
  return state.phase === 'finished' ? undefined : state.questions[state.current];
}

/** The answer to the current question, while its feedback is shown. */
export function lastAnswer(state: RoundState): AnswerRecord | undefined {
  return state.phase === 'feedback' ? state.answers[state.answers.length - 1] : undefined;
}

export function score(state: RoundState): number {
  return state.answers.filter((a) => a.correct).length;
}

/**
 * Records an answer. Ignored unless a question is being asked (e.g. a double click).
 * `typed` is the text of a typed answer, kept with it (ADR 0022).
 */
export function answerQuestion(
  state: RoundState,
  answer: string,
  correct: boolean,
  now: number,
  typed?: string,
): RoundState {
  const question = currentQuestion(state);
  if (state.phase !== 'asking' || !question) return state;
  const record: AnswerRecord = {
    question,
    answer,
    correct,
    askedAt: state.askedAt,
    // Never before the question: the device clock may have stepped back meanwhile, and
    // the server refuses times out of order (ADR 0026).
    answeredAt: Math.max(now, state.askedAt),
  };
  if (typed !== undefined) record.typed = typed;
  return { ...state, answers: [...state.answers, record], phase: 'feedback' };
}

/** Moves on from feedback to the next question, or finishes the round. */
export function nextQuestion(state: RoundState, now: number): RoundState {
  if (state.phase !== 'feedback') return state;
  // Never before the last answer, whatever the device clock did meanwhile.
  const at = Math.max(now, state.answers.at(-1)?.answeredAt ?? state.startedAt);
  if (state.current + 1 >= state.questions.length) {
    return { ...state, phase: 'finished', finishedAt: at };
  }
  return { ...state, current: state.current + 1, phase: 'asking', askedAt: at };
}

/** The result of a finished round; undefined while it is still running. */
export function roundResult(state: RoundState): RoundResult | undefined {
  if (state.phase !== 'finished' || state.finishedAt === null) return undefined;
  return {
    config: state.config,
    answers: [...state.answers],
    score: score(state),
    total: state.questions.length,
    startedAt: state.startedAt,
    finishedAt: state.finishedAt,
    durationMs: answeringTime(state.answers),
  };
}

/**
 * How long the questions were asked (ADR 0026): the time from each question showing to
 * its answer, added up. The time an answer shows, until "Next" or speedrun moves on,
 * doesn't count, so studying the map never costs time.
 */
export function answeringTime(answers: readonly Pick<AnswerRecord, 'askedAt' | 'answeredAt'>[]) {
  return answers.reduce((sum, { askedAt, answeredAt }) => sum + (answeredAt - askedAt), 0);
}

/**
 * Goes on with a round the player left at `leftAt` and came back to at `now` (issue
 * #77): a question asked meanwhile moves later by the time away, so only the time it was
 * really asked counts (ADR 0029). An answer showing, or a finished round, has no clock
 * to stop.
 */
export function resumeRound(state: RoundState, leftAt: number, now: number): RoundState {
  if (state.phase !== 'asking') return state;
  const away = now - leftAt;
  // A clock that stepped back meanwhile moves nothing earlier.
  if (!(away > 0)) return state;
  // Not later than now: two waits can overlap (a map still being drawn on a page left
  // meanwhile), and the time in both is left out once.
  return { ...state, askedAt: Math.max(state.askedAt, Math.min(state.askedAt + away, now)) };
}

export type RoundAction =
  | { type: 'answer'; answer: string; typed?: string; correct: boolean; now: number }
  | { type: 'next'; now: number }
  | { type: 'resume'; leftAt: number; now: number };

/** The same transitions as a reducer, for `useReducer` (start with `startRound`). */
export function roundReducer(state: RoundState, action: RoundAction): RoundState {
  switch (action.type) {
    case 'answer':
      return answerQuestion(state, action.answer, action.correct, action.now, action.typed);
    case 'next':
      return nextQuestion(state, action.now);
    case 'resume':
      return resumeRound(state, action.leftAt, action.now);
  }
}

/** Picks up to `count` distinct target countries, in random order, as questions. */
export function pickQuestions(
  targetIds: readonly string[],
  count: number,
  rng: Rng = Math.random,
): Question[] {
  return pickRandom(targetIds, count, rng).map((targetId) => ({ targetId }));
}
