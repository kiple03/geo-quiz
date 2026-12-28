import type { ComponentType } from 'react';
import type { ExtraDatasetId, GameData } from '../../data/load';
import type { Country } from '../../data/types';
import type { Rng } from '../engine/random';
import type { AnswerMethod, AnswerRecord, Question, RoundConfig } from '../engine/types';

/**
 * A game mode is a plugin: the menu lists every registered mode and the game screen
 * runs whichever one the route names (ADR 0003). Adding a mode means adding a folder
 * under `game/modes/` and its game's entry in `game/games.ts` (ADR 0074).
 */
export interface GameModeInfo {
  /**
   * Stable id, used in the URL (`/play/:modeId`) and in saved rounds. A new mode also
   * adds it to the backend's `round/GameModes`, or its rounds can't be saved (ADR 0012).
   */
  id: string;
  /** The game's name, also its choice in a start screen's "Question" row. */
  title: string;
  /**
   * How the player can answer (ADR 0022), the default first. Kept in step with the
   * backend's `round/GameModes`, or rounds with a missing method can't be saved.
   */
  answerMethods: readonly [AnswerMethod, ...AnswerMethod[]];
  /**
   * The answer methods with leaderboards, all if left out; the others only count for the player's
   * own bests (ADR 0076). In step with the backend's `GameModes.RANKED`.
   */
  ranked?: readonly AnswerMethod[];
  /**
   * What a round is like with each answer method the mode offers, for its start screen,
   * e.g. "A country is named. Click it on the map." (one per method, tested).
   */
  descriptions: Readonly<Partial<Record<AnswerMethod, string>>>;
}

/** What the game screen passes to a mode's `Play` component for one question. */
export interface PlayProps {
  data: GameData;
  /** The round's settings, e.g. its regions (shared filters are already applied). */
  config: RoundConfig;
  question: Question;
  /** Answers to the earlier questions to mark on the map, in order; none in the Daily voyage. */
  history: readonly AnswerRecord[];
  /**
   * The first question shown since the round came on screen: its start, or the question
   * a player came back to (ADR 0029). A map starts on the round's area then, not on the
   * view of the last map shown. Undefined counts as false.
   */
  firstShown?: boolean;
  /** The answer to this question while its feedback is shown; undefined while asking. */
  feedback: AnswerRecord | undefined;
  /** Call once with the player's answer. Later calls are ignored by the engine. */
  onAnswer: (answer: string) => void;
  /**
   * In a round answered by typing (`config.answerMethod === 'type'`): call once with the
   * text as typed. The mode's `matchTyped` turns it into the answer.
   */
  onTypedAnswer: (text: string) => void;
  /**
   * Call when the question could only be seen from now on, not since `from` (a time in ms),
   * e.g. a map still being drawn: that time doesn't count.
   */
  onWaited?: (from: number) => void;
}

/**
 * The parts that make a mode its own. Everything else is shared: the round flow in the
 * engine (game/engine), score, progress and "Next" in RoundView, results in ResultsView.
 */
export interface GameMode extends GameModeInfo {
  /**
   * Datasets the mode needs besides the countries, e.g. `['world']` for a map. The game
   * screen loads them before the round starts; the mode reads them with
   * `requireDataset(data, id)`. Omit if the countries are enough (ADR 0007).
   */
  datasets?: readonly ExtraDatasetId[];
  /**
   * The countries this mode can ask about. Shared filters such as `RoundConfig.regions`
   * are applied afterwards for every mode (game/setup.ts), so don't filter for them here.
   * Reads the countries only, never `datasets`: screens count the pool (e.g. the Countries
   * chips) without loading the mode's other data.
   */
  questionPool(data: GameData): readonly Country[];
  /**
   * Optional: show a globe beside the question, and the map of the asked country once
   * answered (ADR 0038); `capital` also marks and names its capital. The
   * round draws it, outside `Play`, so it lasts from question to question.
   */
  inset?: 'country' | 'capital';
  /**
   * Optional: builds the round's questions from the filtered pool, e.g. to add
   * multiple-choice `options`. Without it, `config.questionCount` distinct countries
   * are picked at random. May return fewer questions; an empty list is shown as
   * "no questions match".
   */
  buildQuestions?(
    pool: readonly Country[],
    config: RoundConfig,
    data: GameData,
    rng: Rng,
  ): Question[];
  /**
   * Optional: what the start screen's example (`start/Specimen`) asks about for a round on these
   * regions, and which countries may be its wrong options. Without it, one is picked at random,
   * the same each time.
   */
  example?(data: GameData, regions: readonly string[]): { asked: string; from: Country[] };
  /**
   * Optional: called once when a round starts, e.g. to fetch the round's flag images
   * ahead, so later questions don't wait for them.
   */
  preload?(questions: readonly Question[], data: GameData): void;
  isCorrect(question: Question, answer: string, data: GameData): boolean;
  /**
   * Required when `answerMethods` has `type`: the country (id) a typed text names for
   * this question, or '' when it names none (ADRs 0022, 0023). The spelling rule is
   * `typing/typedKey.ts`; this only says which names count, e.g. capitals.
   */
  matchTyped?(text: string, question: Question, data: GameData): string;
  /** How a question reads in the results list, e.g. the country or capital asked for. */
  describeQuestion(question: Question, data: GameData): string;
  /** How an answer reads in the results list, e.g. a country name. */
  describeAnswer(answer: string, data: GameData): string;
  /** Its right answers count on none of the player's globes (ADR 0057). */
  offGlobe?: true;
  /** Optional: the picture of what was asked in the results' log, instead of its flag. */
  LogPicture?: ComponentType<{ data: GameData; id: string }>;
  /** Renders the prompt and the input for one question, plus its feedback. */
  Play: ComponentType<PlayProps>;
}
