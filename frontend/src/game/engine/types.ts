/**
 * Types shared by every game mode (ADR 0003). All of them are plain, serializable data.
 * A round result is saved through `POST /api/rounds`, in the shape ADR 0012 gives (ISO
 * times, no score), not as-is.
 */

export const DEFAULT_QUESTION_COUNT = 10;

/**
 * How the player answers (ADR 0022): clicking the map, picking from four, or typing the
 * name. A round setting, not a mode: each method has its own leaderboards and bests. A
 * mode lists the ones it offers in `GameModeInfo.answerMethods`.
 */
export type AnswerMethod = 'click' | 'pick' | 'type';

const ANSWER_METHODS: readonly unknown[] = ['click', 'pick', 'type'] satisfies AnswerMethod[];

/** Whether `value` (e.g. read from storage or the API) is an answer method. */
export function isAnswerMethod(value: unknown): value is AnswerMethod {
  return ANSWER_METHODS.includes(value);
}

/** How a round is set up. New options (time limit, ...) are added here. */
export interface RoundConfig {
  modeId: string;
  answerMethod: AnswerMethod;
  questionCount: number;
  /**
   * Pause before moving on by itself after a correct answer; null (the default) =
   * always wait for "Next", so the player can look at the answer on the map.
   */
  autoAdvanceMs: number | null;
  /**
   * Only ask about countries in these regions (`Country.region`, e.g. "Africa").
   * Empty = the whole world. Applied to every mode in one place (game/setup.ts).
   */
  regions: readonly string[];
  /**
   * Also ask about territories (ADR 0027); false (the default) = only places with
   * `Country.isCountry`. Applied with `regions` (game/setup.ts).
   */
  territories: boolean;
}

/**
 * The settings a round uses unless the player (or the URL) changes them. `answerMethod`
 * is the mode's default, the first of its `answerMethods`.
 */
export function defaultRoundConfig(modeId: string, answerMethod: AnswerMethod): RoundConfig {
  return {
    modeId,
    answerMethod,
    questionCount: DEFAULT_QUESTION_COUNT,
    autoAdvanceMs: null,
    regions: [],
    territories: false,
  };
}

/** One question. Serializable, so it can be stored in results or come from a server. */
export interface Question {
  /** What is asked about: a `Country.id` today, later e.g. a state code. */
  targetId: string;
  /** Choices offered to the player, for multiple-choice modes (ids, like `targetId`). */
  options?: readonly string[];
}

export interface AnswerRecord {
  question: Question;
  /**
   * What the player answered, e.g. the id of the clicked country. In a round answered by
   * typing, the country the text names, or '' when it names none (ADR 0022).
   */
  answer: string;
  /** In a round answered by typing: the text as typed. */
  typed?: string;
  correct: boolean;
  /** When the question was shown, epoch milliseconds (ADR 0026). */
  askedAt: number;
  /** Epoch milliseconds. */
  answeredAt: number;
}

/** A finished round. Saving it converts it to the API's shape first (ADR 0012). */
export interface RoundResult {
  config: RoundConfig;
  answers: AnswerRecord[];
  score: number;
  total: number;
  /** Epoch milliseconds. */
  startedAt: number;
  finishedAt: number;
  /**
   * The round's time (ADR 0026): how long its questions were asked, the sum of each
   * answer's `answeredAt - askedAt`. The time an answer shows doesn't count.
   */
  durationMs: number;
}
