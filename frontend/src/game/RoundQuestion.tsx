import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ActionDispatch } from 'react';
import { countryName, type GameData } from '../data/load';
import { focusInPlace } from '../ui/focusInPlace';
import ScaleBar, { type ScaleSegment } from '../ui/ScaleBar';
import {
  currentQuestion,
  lastAnswer,
  score,
  type RoundAction,
  type RoundState,
} from './engine/round';
import type { AnswerRecord, Question, RoundConfig } from './engine/types';
import InsetMap, { type PastAnswer } from './inset/InsetMap';
import type { GameMode } from './modes/types';
import { regionsFrame, regionsLabel } from './regions';
import { centreFor } from './start/globeDrawing';
import { typedCapitalIndex } from './typing/names';
import { clipTyped } from './typing/typedKey';
import { useTypingRoom } from './useTypingRoom';

interface RoundQuestionProps {
  state: RoundState;
  dispatch: ActionDispatch<[RoundAction]>;
  /** The game of the question on screen, and its settings. */
  mode: GameMode;
  data: GameData;
  config: RoundConfig;
  /** As in `PlayProps`. */
  firstShown: boolean;
  /** The button after the last question. */
  finishLabel: string;
  /** Every question has a clean map, without the answers before it. */
  cleanMap?: boolean;
}

/**
 * The question of a round that is on screen, in any game: how far the round is, the mode's
 * `Play`, "Next" and the map beside it. Shared by a game's round (`RoundView`) and the Daily
 * voyage's, whose questions are of different games (`voyage/VoyageRoundScreen`).
 */
function RoundQuestion({
  state,
  dispatch,
  mode,
  data,
  config,
  firstShown,
  finishLabel,
  cleanMap = false,
}: RoundQuestionProps) {
  const feedback = lastAnswer(state);

  // When a new question starts, put focus where the player answers (the element the
  // mode marks with `data-autofocus`, else the round itself), so keyboard and
  // screen-reader players can go on (ADR 0005). Only if focus was lost, e.g. with the
  // focused "Next" button, or is still inside the round:
  // focus the player moved elsewhere (e.g. to the header) is left alone.
  const roundRef = useRef<HTMLDivElement>(null);
  const keyboard = useTypingRoom(roundRef);
  const questionIndex = state.current;
  useEffect(() => {
    const round = roundRef.current;
    if (!round) return;
    const active = document.activeElement;
    const lost = !active || active === document.body;
    if (!lost && !round.contains(active)) return;
    const target = round.querySelector<HTMLElement | SVGElement>('[data-autofocus]') ?? round;
    // No scrolling to the target. The round fits on the screen (ADR 0036), so normally
    // nothing moves; where it can't (very large text), or the player scrolled to the
    // footer, the top of the round is brought back, so they see what to find.
    target.focus({ preventScroll: true });
    round.querySelector('.round-scale')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [questionIndex]);

  // Every answer waits for "Next", so the player can study the map; a round set up
  // with `autoAdvanceMs` moves on by itself after a right one ("Next" early cancels it).
  // Taking hold of the map beside the question keeps it too (ADR 0038): `held` is the
  // question it was done on.
  const [held, setHeld] = useState<number>();
  const autoAdvanceMs = feedback?.correct && held !== state.current ? config.autoAdvanceMs : null;
  useEffect(() => {
    if (autoAdvanceMs === null) return;
    const timer = setTimeout(() => dispatch({ type: 'next', now: Date.now() }), autoAdvanceMs);
    return () => clearTimeout(timer);
  }, [dispatch, autoAdvanceMs, state.answers.length]);

  const { answers, questions: asked, current } = state;
  const history = useMemo(
    () => (cleanMap ? [] : answers.slice(0, current)),
    [cleanMap, answers, current],
  );
  const past = useMemo(
    () => history.map(({ correct }, i) => ({ id: asked[i].targetId, correct })),
    [history, asked],
  );

  const question = currentQuestion(state);
  if (!question) return null;
  const isLast = state.current + 1 === state.questions.length;
  const Play = mode.Play;

  const answer = (value: string, typed?: string) =>
    dispatch({
      type: 'answer',
      answer: value,
      typed,
      correct: mode.isCorrect(question, value, data),
      now: Date.now(),
    });
  // A typed answer is the country the text names, by the mode's rule (ADR 0022).
  const answerTyped = (text: string) => {
    const typed = clipTyped(text);
    answer(mode.matchTyped?.(typed, question, data) ?? '', typed);
  };

  return (
    <div
      className={`round${mode.inset ? ' round--inset' : ''}${keyboard ? ' round--keyboard' : ''}`}
      ref={roundRef}
      tabIndex={-1}
    >
      <div className="round-progress">
        <div className="round-scale">
          {/* One segment per question: answered ones show right/wrong, the current one
              is outlined. "Question N of M" and the score say the same in text. */}
          <ScaleBar
            className="round-scale-bar"
            segments={state.questions.map((_, i): ScaleSegment => {
              const answered = state.answers[i];
              if (answered) return answered.correct ? 'right' : 'wrong';
              return i === state.current ? 'current' : 'upcoming';
            })}
          />
          <ScaleLabels count={state.questions.length} />
        </div>
        <p className="round-count note">
          Question {state.current + 1} of {state.questions.length}
          <span className="round-score visually-hidden">
            {' '}
            Score: <strong>{score(state)}</strong>
          </span>
        </p>
      </div>
      <Play
        // A fresh instance per question, so state inside a mode (typed text, a chosen
        // option) never carries over to the next question.
        key={state.current}
        data={data}
        config={config}
        question={question}
        history={history}
        firstShown={firstShown}
        feedback={feedback}
        onAnswer={answer}
        onTypedAnswer={answerTyped}
        onWaited={(from) => dispatch({ type: 'resume', leftAt: from, now: Date.now() })}
      />
      {/* Under the question, beside the map's feedback (game.css). */}
      <div className="round-next" data-over-map="bottom">
        {feedback && (
          <NextButton onClick={() => dispatch({ type: 'next', now: Date.now() })}>
            {isLast ? finishLabel : 'Next question'}
          </NextButton>
        )}
      </div>
      {/* Outside Play, so it lasts from question to question and can glide back. */}
      {mode.inset && (
        <RoundInset
          kind={mode.inset}
          data={data}
          config={config}
          question={question}
          feedback={feedback}
          past={past}
          onExplore={() => setHeld(state.current)}
        />
      )}
    </div>
  );
}

/**
 * "Next question", focused as it appears, so Enter goes on and screen readers find it
 * (ADR 0005), without moving the page (not `autoFocus`, which scrolls).
 */
function NextButton({ onClick, children }: { onClick: () => void; children: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => focusInPlace(ref.current), []);
  return (
    <button ref={ref} type="button" className="button button--primary" onClick={onClick}>
      {children}
    </button>
  );
}

interface RoundInsetProps {
  kind: 'country' | 'capital';
  data: GameData;
  config: RoundConfig;
  question: Question;
  feedback: AnswerRecord | undefined;
  past: readonly PastAnswer[];
  onExplore: () => void;
}

/** The map beside the current question (ADR 0038), with its caption. */
function RoundInset({ kind, data, config, question, feedback, past, onExplore }: RoundInsetProps) {
  const frame = useMemo(() => regionsFrame(config.regions), [config.regions]);
  const centre = useMemo(() => centreFor(config.regions), [config.regions]);
  const world = data.datasets.world;
  if (!world) return null;
  const country = data.countriesById.get(question.targetId);
  const name = countryName(data, question.targetId);
  // The one the player typed, if the country has several: a right "La Paz" marks La Paz.
  const typed = feedback?.correct ? feedback.typed : undefined;
  const typedIndex = country && typed !== undefined ? typedCapitalIndex(country, typed) : -1;
  const capitalIndex = Math.max(0, typedIndex);
  const capitalName = country?.capitals[capitalIndex];
  const capitalAt = country?.capitalPositions[capitalIndex];
  const capital =
    kind === 'capital' && capitalName && capitalAt
      ? { name: capitalName, lonLat: capitalAt }
      : undefined;
  let caption = regionsLabel(config.regions) ?? 'The world';
  if (feedback) {
    if (capital) caption = `${capital.name}, capital of ${name}`;
    else caption = country?.subregion ? `${name}, ${country.subregion}` : name;
  }
  return (
    <InsetMap
      world={world}
      frame={frame}
      centre={centre}
      targetId={question.targetId}
      answer={feedback ? (feedback.correct ? 'right' : 'wrong') : undefined}
      // '' when a typed answer named no country.
      pickedId={feedback && !feedback.correct && feedback.answer ? feedback.answer : undefined}
      // Speedrun moves on before the globe has turned (ADR 0038).
      quick={feedback?.correct === true && config.autoAdvanceMs !== null}
      past={past}
      capital={capital}
      caption={caption}
      onExplore={onExplore}
    />
  );
}

/** A scale bar's figures: 0, the middle (when it is whole) and the end. Decoration. */
function ScaleLabels({ count }: { count: number }) {
  const marks = count % 2 === 0 && count > 2 ? [0, count / 2, count] : [0, count];
  return (
    <div className="round-scale-labels" aria-hidden="true">
      {marks.map((n) => (
        <span key={n}>{n}</span>
      ))}
    </div>
  );
}

export default RoundQuestion;
