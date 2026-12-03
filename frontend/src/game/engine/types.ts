/**
 * Types shared by every game mode (ADR 0003). All of them are plain, serializable data.
 * A round result is saved through `POST /api/rounds`, in the shape ADR 0012 gives (ISO
 * times, no score), not as-is.
 */

export const DEFAULT_QUESTION_COUNT = 10;
export const DEFAULT_AUTO_ADVANCE_MS = 1000;

/** How a round is set up. New options (time limit, ...) are added here. */
export interface RoundConfig {
  modeId: string;
  questionCount: number;
  /** Pause before moving on after a correct answer; null = always wait for "Next". */
  autoAdvanceMs: number | null;
  /**
   * Only ask about countries in these regions (`Country.region`, e.g. "Africa").
   * Empty = the whole world. Applied to every mode in one place (game/setup.ts).
   */
  regions: readonly string[];
}

/** The settings a round uses unless the player (or later the URL) changes them. */
export function defaultRoundConfig(modeId: string): RoundConfig {
  return {
    modeId,
    questionCount: DEFAULT_QUESTION_COUNT,
    autoAdvanceMs: DEFAULT_AUTO_ADVANCE_MS,
    regions: [],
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
  /** What the player answered, e.g. the id of the clicked country. */
  answer: string;
  correct: boolean;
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
}
